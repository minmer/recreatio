/**
 * 2026-12-27 — A SESSION ON A SONG OF A WIDER CIRCLE, CHECKED (area `base` of `app-cantorium-check.mjs`; `store/score.ts`, `ui/session/baseVoices.ts`,
 * `store/publish.ts`): the public score is used without a copy and a take keeps the version it was sung with; the public voices are there, one
 * singer for every voice I have not sung is heard; a mix points at them and says when one was replaced, moved or taken away; it goes no further
 * than their circle and takes their singers along; and the public side never holds a trace of what I add. In memory, short tones, invented words.
 */
import { FILE_STORE } from './voices.mjs';

const NOTES = { C: 'C', D: 'D', E: 'E', G: 'G' };
const xml = (soprano, alto) => {
  const part = (id, name, steps, oct) => `<part id="${id}"><measure number="1"><attributes><divisions>1</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>${steps.map((s) => `<note><pitch><step>${NOTES[s]}</step><octave>${oct}</octave></pitch><duration>1</duration><voice>1</voice><type>quarter</type><lyric><syllabic>single</syllabic><text>la</text></lyric></note>`).join('')}</measure></part>`;
  return `<?xml version="1.0"?><score-partwise version="4.0"><part-list><score-part id="P1"><part-name>Sopran</part-name></score-part><score-part id="P2"><part-name>Alt</part-name></score-part></part-list>${part('P1', 'Sopran', soprano, 5)}${part('P2', 'Alt', alto, 4)}</score-partwise>`;
};

export async function run(kit) {
  const S = `${kit.APP}cantorium/store/`;
  const m = await kit.bundle(`
    export * from '${S}docs';
    export * from '${S}sessions';
    export * from '${S}takes';
    export * from '${S}finished';
    export * from '${S}publish';
    export * from '${S}score';
    export { FLAC_CODEC } from '${S}audio';
    export { sessionZip, importSessionZip } from '${S}studioJson';
    export { baseVoicesOf, heardOf, mixVoiceOf, mixVoiceNow, baseMaster } from '${kit.APP}cantorium/ui/session/baseVoices';
    export { headphoneSources } from '${kit.APP}cantorium/ui/record/rig';
    export { HEARING_DEFAULT, takeLevels, withPreset } from '${kit.APP}cantorium/ui/record/hearing';
    export { parseMusicXml } from '${kit.APP}music/score/musicxml';
    export { shownToVisitors } from '${kit.APP}library/voices/lines';
    import { MemoryStore } from '${kit.APP}cogita/memoryBase';
    ${FILE_STORE}
  `, 'base');
  const rows = [], row = (name, value, limit, ok) => rows.push(kit.row('base', name, value, '', limit, ok));
  const SR = 48000, codec = m.FLAC_CODEC, opts = { codec };

  /* The service's list of voices (0162), also for a mix that takes over the singers of others (`of`). */
  const list = [], realFetch = globalThis.fetch;
  const answer = (x, status = 200) => new Response(JSON.stringify(x), { status, headers: { 'content-type': 'application/json' } });
  globalThis.fetch = async (url, init = {}) => {
    const lib = /library\/([^/]+)\/voices$/.exec(String(url))?.[1], body = init.body === undefined ? null : JSON.parse(init.body);
    if (lib === undefined) return answer({}, 404);
    if (init.method !== 'POST') return answer({ voices: list.filter((x) => x.library === lib).map((x) => x.file) });
    const singers = body.of === undefined ? [body.singer] : [...new Set(list.filter((x) => body.of.includes(x.file)).map((x) => x.singer))];
    if (body.of !== undefined && !body.of.every((f) => list.some((x) => x.file === f))) return answer({ error: 'x' }, 404);
    for (const file of body.files) for (const singer of singers) list.push({ library: lib, singer, file });
    return answer({ ok: true });
  };

  try {
    /* Two studios (the choir that published, and mine), the public Library, and the closed one of my area. */
    const theirs = new m.FileStore('studio-t', 'area-t'), mine = new m.FileStore('studio-m', 'area-m'), open = new m.FileStore('lib-open', 'area-open'), choir = new m.FileStore('lib-choir', 'area-m');
    const libs = new Map([[open.libraryId, open], [choir.libraryId, choir]]);
    let away = false;
    for (const s of [theirs, mine]) s.elsewhere = async (id) => (away ? null : libs.get(id.toLowerCase()) ?? null);
    const all = { store: open, everyone: true, writes: true, home: false }, own = { store: choir, everyone: false, writes: true, home: true }, places = [own, all], wider = (a, b) => a === open && b === choir;
    const v1 = xml(['C', 'D', 'E', 'G'], ['E', 'E', 'G', 'G']), v2 = xml(['C', 'D', 'E', 'G'], ['E', 'D', 'G', 'G']);
    const musicXml = (text) => new File([text], 'laruma.musicxml', { type: 'application/vnd.recordare.musicxml+xml' });
    const scoreRef = await open.upload(musicXml(v1)), work = await open.save({ kind: 'work', data: { workType: 'score', title: 'Laruma', files: [{ id: 'f1', label: 'Score', file: scoreRef, version: '1' }] } });
    const link = (fileId = 'f1', version = '1') => ({ from: 'library', library: { libraryId: open.libraryId, entryId: work.id, fileId, version } });
    const device = { inputId: 'i', inputLabel: 'I', outputId: 'o', outputLabel: 'O', channel: 0, sampleRate: SR, bufferSize: 128, latencyMs: 0, spreadMs: 0, driftPpm: 0, measuredAt: '2026-12-27T10:00:00Z' };
    const tone = (hz) => Float32Array.from({ length: SR * 2 }, (_, i) => 0.2 * Math.sin((2 * Math.PI * hz * i) / SR));
    const sing = async (studio, session, track, hz) => { const t = await m.saveTake(studio, { session, track, channels: [tone(hz)], sr: SR, at: 0, latencyMs: 0, driftPpm: 0, device }, opts); await m.updateTrack(studio, track, { active: t.id }); return t; };
    const finish = (studio, id) => m.finishVoice(studio, id, { songEnd: 2, codec, render: async (k) => { const d = m.studioIndex(studio).takes.get(k).doc, x = await m.loadTakeAudio(studio, d, opts); return { audio: x.channels[0], sr: x.sr, at: d.at }; } });
    const singer = (studio, name, consent) => m.saveVoice(studio, { v: 1, name, tendencies: [], strengths: { center: 0.7, drift: 0.3, timing: 0.5, leveling: 0.5 }, takes: 0, ...(consent === undefined ? {} : { consent: { yes: true, name: consent, at: '2026-12-27T10:00:00Z' } }) });
    const parts = [['Sopran', 'P1'], ['Alt', 'P2']], tracksOf = (who) => parts.map(([name, partId], i) => ({ name, role: i === 0 ? 'lead' : 'harmony', part: { partId, voice: '1' }, voice: who[i] }));
    const doc = (studio, id) => m.studioIndex(studio).sessions.get(id).doc;

    /* -- they publish a soprano (two singers) from the public score -- */
    const anna = await singer(theirs, 'Anna Nowa', 'first'), ewa = await singer(theirs, 'Ewa Dawna', 'full');
    const t = await m.createSession(theirs, { title: 'Laruma', mode: 'free', tracks: [...tracksOf([anna, ewa]), { name: 'Sopran', role: 'lead', part: { partId: 'P1', voice: '1' }, voice: ewa }] });
    await m.attachScore(theirs, t.id, musicXml(v1), link(), { ...scoreRef, library: open.libraryId });
    for (const [i, hz] of [[0, 523], [2, 525]]) { await sing(theirs, t.id, t.tracks[i], hz); await finish(theirs, t.tracks[i]); }
    const put = (tracks, more = {}) => m.publishVoices(theirs, all, [all], () => false, { session: t.id, tracks, unnamed: 'Voice', codec, ...more });
    const recording = (await put([t.tracks[0], t.tracks[2]])).recording;

    /* -- my session on the public score -- */
    const before = JSON.stringify(open.all()), filesBefore = open.files.size;
    const me = await singer(mine, 'Maria Cicha'), s = await m.createSession(mine, { title: 'Moja próba', mode: 'free', tracks: tracksOf([me, me]) });
    await m.attachScore(mine, s.id, musicXml(v1), link(), { ...scoreRef, library: open.libraryId });
    const src = doc(mine, s.id).score, read = await (await m.loadScoreFile(mine, src)).text();
    row('a session on a public score: no copy of it in the studio, and it opens', `${mine.files.size} files in the studio; ${src.file.library}; ${read === v1 ? 'the same notes' : 'differs'}`, '0; lib-open; the same notes', mine.files.size === 0 && src.file.library === open.libraryId && src.file.file === scoreRef.file && read === v1);
    const code = async (f) => { try { await f(); return 'went through'; } catch (e) { return e.code ?? e.message; } };
    away = true;
    const noNet = await code(() => m.loadScoreFile(mine, src));
    away = false;
    const kept = open.files.get(scoreRef.file);
    open.files.delete(scoreRef.file);
    const gone = await code(() => m.loadScoreFile(mine, src));
    open.files.set(scoreRef.file, kept);
    row('where it cannot be read, the session says which it is: not on this device, or gone from there', `${noNet}, ${gone}`, 'scoreAway, scoreGone', noNet === 'scoreAway' && gone === 'scoreGone');

    /* -- the voices of the base -- */
    const name = (id) => ({ 'lib-open': 'Songs for all', 'lib-choir': 'Choir' })[id];
    const voices = (isBase = () => true) => m.baseVoicesOf(doc(mine, s.id), places, isBase, name);
    const base = voices(), rowsOf = () => m.studioIndex(mine).tracksOf.get(s.id), who = (v) => `${v.name}/${v.line.singer}`;
    row('the finished voices of the base are there with the name of their circle; the session stores nothing of them', `${base.map(who).join(', ')} (${[...new Set(base.map((v) => v.circle))].join()}); ${JSON.stringify(mine.all().map((e) => e.data)).includes(base[0].line.id) ? 'stored' : 'nothing stored'}`, 'Sopran/Anna, Sopran/Ewa Dawna (Songs for all); nothing stored', base.map(who).join() === 'Sopran/Anna,Sopran/Ewa Dawna' && base.every((v) => v.circle === 'Songs for all') && !JSON.stringify(mine.all().map((e) => e.data)).includes(base[0].line.id));
    row('their own session does not meet its own voices again; a circle not everybody in the studio reads is no base', `${m.baseVoicesOf(doc(theirs, t.id), [all], () => true, name).length}, ${voices((p) => p !== all).length}`, '0, 0', m.baseVoicesOf(doc(theirs, t.id), [all], () => true, name).length === 0 && voices((p) => p !== all).length === 0);
    const auto = m.heardOf(base, rowsOf(), {}), second = m.heardOf(base, rowsOf(), { [base[0].id]: false, [base[1].id]: true });
    row('heard by itself: one singer of a voice I have not sung; my choice counts', `${base.filter((v) => auto.has(v.id)).map(who).join()}; then ${base.filter((v) => second.has(v.id)).map(who).join()}`, 'Sopran/Anna; then Sopran/Ewa Dawna', auto.size === 1 && auto.has(base[0].id) && second.size === 1 && second.has(base[1].id));

    /* -- in my headphones, my alto beside it -- */
    const score = m.parseMusicXml(v1), src1 = { id: base[0].id, part: base[0].part, sound: async (sr) => ({ audio: tone(523), sr, at: -1 }) };
    const hear = (armed) => m.headphoneSources({ store: mine, session: doc(mine, s.id), tracks: rowsOf(), score, timeline: score, armed, sr: SR, levels: m.takeLevels(m.withPreset(m.HEARING_DEFAULT, 'backing')), metronome: false, from: 0, end: 4, base: [src1] });
    const alto = await hear(s.tracks[1]), sop = await hear(s.tracks[0]);
    row('singing the alto, the public soprano is in the headphones instead of its guide; singing the soprano, it is not', `${alto.map((x) => x.id).join()} | ${sop.some((x) => x.id === base[0].id) ? 'on top of me' : 'not on top of me'}`, 'the voice, no guide of the soprano | not on top of me', alto.some((x) => x.id === base[0].id && x.at === -1) && !alto.some((x) => x.id === `guide:${s.tracks[0]}`) && !sop.some((x) => x.id === base[0].id));

    /* -- a mix that points at it -- */
    const sung = await sing(mine, s.id, s.tracks[1], 330);
    await finish(mine, s.tracks[1]);
    const chain = { role: 'lead' }, voice = m.mixVoiceOf(base[0]);
    await m.saveMix(mine, { v: 1, session: s.id, tracks: { [s.tracks[1]]: chain, [base[0].id]: chain }, bus: {}, voices: { [base[0].id]: voice } });
    const mix = () => [...m.studioIndex(mine).mixes.values()].find((x) => x.doc.session === s.id).doc.voices[base[0].id];
    const master = await m.baseMaster(mine, voice.file, []), made = await m.finishedAudio(theirs, m.studioIndex(theirs).tracks.get(t.tracks[0]).doc.finished, codec);
    const now = () => m.mixVoiceNow(base[0].id, mix(), { voices: voices(), known: true });
    row('the mix points at the voice, copies nothing, and plays its lossless file at its place in the song', `${mine.files.size === 2 ? 'only my own files' : `${mine.files.size} files`}; ${master.audio.length} samples at ${voice.at} s; ${now().state}`, 'only my own files; equal, at −1 s; here', mine.files.size === 2 && master.audio.length === made.length && master.audio.every((x, i) => x === made[i]) && voice.at === -1 && now().state === 'here');
    row('nobody knows the Libraries yet: the mix waits and judges nothing', m.mixVoiceNow(base[0].id, mix(), { voices: [], known: false }).state, 'waiting', m.mixVoiceNow(base[0].id, mix(), { voices: [], known: false }).state === 'waiting');
    /* Replaced there. */
    await sing(theirs, t.id, t.tracks[0], 524); await finish(theirs, t.tracks[0]); await put([t.tracks[0]]);
    const after = now(), old = await m.baseMaster(mine, after.file, [open.libraryId]);
    row('replaced there: the mix says so, keeps the old one, offers the new one, and changes nothing by itself', `${after.state}; plays ${after.file.file === voice.file.file ? 'the old file' : 'another'}${old === null ? ', silent where no device kept it' : ''}; new: ${after.voice.line.file.file !== voice.file.file}`, 'replaced; the old file; new: true', after.state === 'replaced' && after.file.file === voice.file.file && old === null && after.voice.line.file.file !== voice.file.file && mix().file.file === voice.file.file);
    const bytes = after.voice.line.file.sha256, moved = m.mixVoiceNow('base:x', { file: { file: 'a', library: 'lib-choir', sha256: 'h' }, name: 'S', at: -1 }, { known: true, voices: [{ id: 'base:x', line: { library: 'lib-open', lead: 1, file: { file: 'b', sha256: 'h' } } }] });
    row('moved to another circle it is the same voice', `${moved.state}, ${moved.file.library}/${moved.file.file}${bytes === undefined ? '' : ''}`, 'here, lib-open/b', moved.state === 'here' && moved.file.library === 'lib-open' && moved.file.file === 'b');

    /* -- a mix of both goes no further than its voices, and takes their singers along -- */
    const mixed = (to, file, extra = {}) => m.publishVoices(mine, to, places, wider, { session: s.id, tracks: [], unnamed: 'Voice', codec, base: { place: all, recording }, mix: { channels: [tone(300), tone(300)], sr: SR, label: 'Whole', tracks: [s.tracks[1]], voices: [{ file, name: 'Sopran', ...extra }] } });
    const fresh = { ...now().voice.line.file, library: open.libraryId };
    const inside = await code(() => mixed(all, { file: 'x', library: choir.libraryId })), older = await code(() => mixed(own, voice.file, { old: true })), silent = await code(() => mixed(all, fresh));
    row('refused: a voice of a narrower circle, an old version, and my own voice without my yes', `${inside}, ${older}, ${silent}`, 'noConsent before all; voiceOld; noConsent', older === 'voiceOld' && silent === 'noConsent' && inside === 'noConsent' && open.files.size === filesBefore);
    await m.saveVoice(mine, { ...m.studioIndex(mine).voices.get(me).doc, consent: { yes: true, name: 'none', at: '2026-12-27T10:00:00Z' } }, me);
    row('… and with my yes the voice of the narrower circle still stays inside', await code(() => mixed(all, { file: 'x', library: choir.libraryId })), 'voiceInside', await code(() => mixed(all, { file: 'x', library: choir.libraryId })) === 'voiceInside' && open.files.size === filesBefore);
    const privately = await mixed(own, fresh);
    const line = m.tracksIn(choir.own(privately.entryId))[0];
    row('beside my alto in my circle it may stand: an addition, the public entry as it was', `${choir.own(privately.entryId).kind}, ${line.role}; ${list.some((x) => x.library === choir.libraryId) ? 'declared' : 'nothing told to the service'}`, 'addition, whole; nothing told to the service', choir.own(privately.entryId).data.of === recording && line.sung === 'yes' && !list.some((x) => x.library === choir.libraryId));

    /* -- my alto beside the public song: no trace of it there -- */
    await m.publishVoices(mine, own, places, wider, { session: s.id, tracks: [s.tracks[1]], unnamed: 'Voice', codec, base: { place: all, recording } });
    const visitor = JSON.stringify(open.all().map((e) => ({ ...e, data: m.shownToVisitors(e.kind, e.data, new Set(list.filter((x) => x.library === open.libraryId).map((x) => x.file))) })));
    const strip = (x) => x.replace(/"(file|sha256)":"[^"]+"/g, ''), hints = [me, 'Maria', 'Alt', s.id, s.tracks[1], mine.libraryId, choir.libraryId, 'Moja', privately.entryId, sung.id].filter((x) => visitor.includes(x));
    const count = (text) => JSON.parse(text).map((e) => (e.data.tracks ?? []).length).join();
    row('what a visitor is told holds nothing of my alto: no name, no id, no number of voices', `${hints.length} hints; ${count(before)} → ${count(visitor)} lines; ${open.files.size} files`, `0; the same; ${filesBefore}`, hints.length === 0 && count(before) === count(visitor) && open.files.size === filesBefore && strip(visitor).length === strip(JSON.stringify(open.all())).length);
    const mineToo = m.baseVoicesOf(doc(mine, s.id), places, () => true, name);
    row('my own published alto is no voice of the base in my session', `${mineToo.map(who).join(', ')}`, 'the two sopranos', mineToo.length === 2 && mineToo.every((v) => v.name === 'Sopran'));

    /* The singer goes: gone in the mix, and not played even where a device has it. */
    await m.withdrawSinger(theirs, [all], anna, async () => ({ files: [] }));
    const off = now();
    row('taken away by its singer: gone in the mix, and nothing to play', `${off.state}, ${off.file}`, 'gone, null', off.state === 'gone' && off.file === null);

    /* -- a newer version of the score -- */
    const newer = await open.upload(musicXml(v2));
    await sing(mine, s.id, s.tracks[0], 523);
    await m.attachScore(mine, s.id, musicXml(v2), link('f2', '2'), { ...newer, library: open.libraryId });
    const d2 = doc(mine, s.id), takes = [...m.studioIndex(mine).takes.values()].filter((x) => x.doc.session === s.id);
    const versions = takes.map((x) => `${rowsOf().find((r) => r.id === x.doc.track).doc.name} ${m.scoreOfTake(d2, x.doc).library.version}`).sort().join(', ');
    row('a newer version: a take whose notes changed keeps the one it was sung with, the others go along', `${versions}; ${(d2.earlier ?? []).length} earlier; ${await (await m.loadScoreFile(mine, m.scoreOfTake(d2, takes.find((x) => x.doc.track === s.tracks[1]).doc))).text() === v1 ? 'it opens' : 'lost'}`, 'Alt 1, Sopran 2; 1; it opens', versions === 'Alt 1, Sopran 2' && d2.earlier.length === 1);

    /* -- as a file: whole without a network, and back again -- */
    const copy = new m.FileStore('studio-x', 'area-x');
    copy.elsewhere = async () => null;
    const back = await m.importSessionZip(copy, await m.sessionZip(mine, s.id)), d3 = doc(copy, back.session), t3 = [...m.studioIndex(copy).takes.values()].find((x) => x.doc.score !== undefined);
    row('the session as a file carries both versions, and opens where the Library is not', `${await (await m.loadScoreFile(copy, d3.score)).text() === v2} ${await (await m.loadScoreFile(copy, m.scoreOfTake(d3, t3.doc))).text() === v1}`, 'true true', await (await m.loadScoreFile(copy, d3.score)).text() === v2 && await (await m.loadScoreFile(copy, m.scoreOfTake(d3, t3.doc))).text() === v1);

    /* -- a session from before: its own copy -- */
    const was = await m.createSession(mine, { title: 'Dawna', mode: 'free', tracks: [] }), n0 = mine.files.size;
    await m.attachScore(mine, was.id, musicXml(v1), link());
    const n1 = mine.files.size;
    await m.attachScore(mine, was.id, musicXml(v1), link(), { ...scoreRef, library: open.libraryId });
    row('a session with a copy of its own opens as before; used where it stands, the copy goes', `${n0} → ${n1} → ${mine.files.size} files; ${doc(mine, was.id).score.file.library}`, '+1, then as before; lib-open', n1 === n0 + 1 && mine.files.size === n0 && doc(mine, was.id).score.file.library === open.libraryId);
  } finally { globalThis.fetch = realFetch; }
  return rows;
}
