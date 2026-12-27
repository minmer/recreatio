/**
 * 2026-12-25 — THE CANTORIUM'S STORE, CHECKED (area `store` of `app-cantorium-check.mjs`): a studio in memory (`MemoryStore` with an
 * in-memory file layer — the shared store's `upload`/`fileBlob`/`removeFiles` — written below), a session with 3 tracks and 4 takes of
 * synthetic singing (`synthVoice`), reloaded through JSON like a sealed envelope; the take audio round trip (24-bit, bit-exact); the
 * analysis cache (typed arrays bit for bit, NaN included; version mismatch → recompute); the render cache (3 kept); 300 steps of
 * undo history; JSON and ZIP export → import into a second studio (same structure, same bytes; publishing: `voices.mjs`); "recordings in the Cantorium" for a score; a take recovered after
 * a crash; deleting takes, tracks and sessions leaves no file behind. FLAC is agent "codec"'s encoder when it is built, otherwise a
 * 24-bit WAV stand-in written here (the row `codec in use` says which).
 */

export async function run(kit) {
  const S = `${kit.APP}cantorium/store/`;
  const m = await kit.bundle(`
    export * from '${S}docs';
    export * from '${S}sessions';
    export { attachScore, loadScoreFile } from '${S}score';
    export * from '${S}takes';
    export * from '${S}audio';
    export * from '${S}analysisCache';
    export * from '${S}renders';
    export * from '${S}history';
    export * from '${S}studioJson';
    export * from '${S}refs';
    export * from '${S}finished';
    export { sungOf } from '${S}sung';
    export { pickStudio } from '${S}studio';
    export { synthVoice } from '${kit.APP}cantorium/bench/synthVoice';
    export { encodeFlac, decodeFlac } from '${kit.APP}cantorium/dsp/codec/flac';
    /* The analysis version as dsp/pipeline.ts writes it; the store takes it as a parameter, so a fixed number does here. */
    export const ANALYSIS_VERSION = 1;
    export { EMPTY_EDITS } from '${kit.APP}cantorium/dsp/types';
    export { newId } from '${kit.APP}core/ids';
    export { isUuid } from '${kit.APP}library/library';
    import { MemoryStore } from '${kit.APP}cogita/memoryBase';
    import type { MediaRef } from '${kit.APP}cogita/schema';

    /** A store without a service that keeps files in memory (what the service would hold sealed). */
    export class FileStore extends MemoryStore {
      files = new Map<string, Blob>();
      uploads = 0;
      override async upload(file: File): Promise<MediaRef> {
        const id = crypto.randomUUID();
        this.files.set(id, new Blob([await file.arrayBuffer()], { type: file.type }));
        this.uploads += 1;
        const type = file.type.startsWith('audio/') ? 'audio' : 'document';
        return { file: id, type, name: file.name, mime: file.type, library: this.libraryId };
      }
      override async fileBlob(ref: MediaRef): Promise<Blob | null> { return this.files.get(ref.file) ?? null; }
      override async removeFiles(files: readonly MediaRef[]): Promise<void> { for (const f of files) this.files.delete(f.file); }
    }
  `, 'store');

  const rows = [];
  const row = (name, value, unit, limit, ok) => rows.push(kit.row('store', name, value, unit, limit, ok));
  const SR = 48000;

  /* -- the codec: agent "codec"'s FLAC, or a 24-bit WAV stand-in ------------------------------------------------------------ */
  let codec = m.FLAC_CODEC;
  let codecName = 'flac';
  try { m.encodeFlac([new Float32Array(64)], SR, 24); } catch { codec = wavStandIn(); codecName = 'wav-24 stand-in (FLAC not built)'; }
  row('codec in use for takes', codecName, '', 'FLAC 24-bit (agent codec)', null);
  const opts = { codec };

  const device = { inputId: 'in-1', inputLabel: 'Interface 1', outputId: 'out-1', outputLabel: 'Headphones', channel: 0, sampleRate: SR, bufferSize: 128, latencyMs: 9.8, spreadMs: 0.1, driftPpm: 0, measuredAt: '2026-12-25T10:00:00Z' };
  const q24 = (x) => { const y = new Float32Array(x.length); for (let i = 0; i < x.length; i++) y[i] = Math.max(-8388608, Math.min(8388607, Math.round(x[i] * 8388608))) / 8388608; return y; };
  const voice = (midi, seconds, seed) => m.synthVoice(
    Array.from({ length: Math.max(1, Math.floor(seconds / 0.8)) }, (_, i) => ({ midi: midi + [0, 2, 4, 5, 7][i % 5], start: 0.3 + i * 0.8, end: 0.3 + i * 0.8 + 0.65, vowel: 'a', consonant: i % 2 === 0 ? 'm' : undefined })),
    { sr: SR, vibrato: { rate: 5.5, extent: 50 }, driftRange: 8, seed, tail: 0.3, noiseDb: -70 }
  );

  /* -- the studio of an area ------------------------------------------------------------------------------------------------ */
  {
    const r = (id, area, at) => ({ libraryId: id, areaId: area, kind: 'studio', createdAt: at, epoch: 1, nameSealed: '', updatedAt: at, entries: 0, published: 0, writes: true });
    const rowsIn = [r('b', 'A1', '2026-12-25T11:00:00Z'), r('a', 'a1', '2026-12-25T10:00:00Z'), { ...r('c', 'A1', '2026-12-01T00:00:00Z'), kind: 'books' }];
    const got = m.pickStudio(rowsIn, 'A1');
    row('studio of an area: the oldest studio row of that area, none elsewhere', got?.libraryId === 'a' && m.pickStudio(rowsIn, 'zz') === null ? 'yes' : `no (${got?.libraryId})`, '', 'yes', got?.libraryId === 'a' && m.pickStudio(rowsIn, 'zz') === null);
  }

  /* -- a session with 3 tracks and 4 takes ------------------------------------------------------------------------------------ */
  const A = new m.FileStore('studio-a', 'area-a');
  const created = await m.createSession(A, {
    title: 'To był on', work: 'Musical', number: 'Nr 2', mode: 'free',
    tracks: [{ name: 'Lead', role: 'lead' }, { name: 'Harmony', role: 'harmony' }, { name: 'Bass', role: 'bass' }],
    mix: (tracks) => ({ tracks: Object.fromEntries(tracks.map((t) => [t.id, { role: t.role, gainDb: 0, pan: 0 }])), bus: { gainDb: 0, target: 'demo' } })
  });
  const [leadId, harmId, bassId] = created.tracks;
  const audios = [q24(voice(64, 8, 1).audio), q24(voice(64, 8, 2).audio), q24(voice(60, 8, 3).audio), q24(voice(48, 8, 4).audio)];
  const placed = [[leadId, audios[0]], [leadId, audios[1]], [harmId, audios[2]], [bassId, audios[3]]];
  const takeIds = [];
  for (const [i, [track, audio]] of placed.entries()) {
    const t = await m.saveTake(A, { session: created.id, track, channels: [audio], sr: SR, at: 0.5 * i, latencyMs: 9.8, driftPpm: 0, device }, opts);
    takeIds.push(t.id);
  }
  /* A second take on the lead is a lane, not the playing take. */
  await m.updateTrack(A, leadId, { comp: { segments: [{ take: takeIds[0], from: 0, to: 4, fadeMs: 20 }, { take: takeIds[1], from: 4, to: 9, fadeMs: 20 }] } });
  await m.updateTrack(A, harmId, { guide: { track: leadId, take: takeIds[0], tightness: 0.8, endings: true, consonants: true } });
  const voiceId = await m.saveVoice(A, { v: 1, name: 'Celebrant', tendencies: [], strengths: { center: 0.7, drift: 0.3, timing: 0.5, leveling: 0.5 }, takes: 0 });
  await m.updateTrack(A, leadId, { voice: voiceId });

  /* Reload: every entry through JSON (as a sealed envelope carries it) into a fresh store over the same files. */
  const reload = async (store) => {
    const fresh = new m.FileStore(store.libraryId, store.areaId);
    fresh.files = store.files;
    await fresh.saveAll(store.all().map((e) => ({ id: e.id, kind: e.kind, data: JSON.parse(JSON.stringify(e.data)) })));
    return fresh;
  };
  const A2 = await reload(A);
  {
    const tracks = m.sessionTracks(A2, created.id);
    const lanes = tracks.map((t) => m.trackTakes(A2, t.id).length);
    const ok = tracks.length === 3 && tracks.map((t) => t.doc.name).join() === 'Lead,Harmony,Bass' && lanes.join() === '2,1,1'
      && tracks[0].doc.voice === voiceId && tracks[0].doc.comp?.segments.length === 2 && tracks[1].doc.guide?.take === takeIds[0]
      && m.trackTakes(A2, leadId).map((t) => t.id).join() === takeIds.slice(0, 2).join() && tracks[1].doc.active === takeIds[2];
    row('session: 3 tracks and 4 takes saved, reloaded (order, lanes, comp, guide, voice)', `${tracks.length} tracks, lanes ${lanes.join('/')}`, '', '3 tracks, lanes 2/1/1', ok);
  }

  /* -- the audio round trip ---------------------------------------------------------------------------------------------------- */
  {
    let worst = 0;
    let sameBytes = true;
    for (const [i, id] of takeIds.entries()) {
      const take = m.studioIndex(A2).takes.get(id).doc;
      const back = await m.loadTakeAudio(A2, take, opts);
      const want = (await codec.decode(await codec.encode([placed[i][1]], SR, 24))).channels[0];
      const got = back.channels[0];
      if (got.length !== want.length || got.length !== placed[i][1].length) worst = Infinity;
      for (let j = 0; j < got.length; j++) worst = Math.max(worst, Math.abs(got[j] - want[j]), Math.abs(got[j] - placed[i][1][j]));
      const stored = new Uint8Array(await (await A2.fileBlob(take.file)).arrayBuffer());
      const again = await codec.encode(back.channels, SR, 24);
      sameBytes &&= stored.length === again.length && stored.every((b, k) => b === again[k]);
      if (take.bits !== 24 || take.samples !== placed[i][1].length || take.sampleRate !== SR) worst = Infinity;
    }
    row('take audio round trip, 24-bit: largest sample difference', worst, '', '0 (bit-exact)', worst === 0);
    row('take audio: stored file = the same audio encoded again (bytes)', sameBytes ? 'equal' : 'differ', '', 'equal', sameBytes);
  }
  {
    const before = m.studioIndex(A).takes.get(takeIds[0]).doc;
    const after = await m.updateTake(A, takeIds[0], { file: { file: 'x', type: 'audio' }, samples: 1, bits: 16, sampleRate: 8000, note: 'n' });
    const ok = after.file.file === before.file.file && after.samples === before.samples && after.bits === 24 && after.sampleRate === SR && after.note === 'n';
    row('a saved take never changes its audio (file, length, bits, rate refused)', ok ? 'kept' : 'changed', '', 'kept', ok);
    await m.updateTake(A, takeIds[0], { note: undefined });
  }
  {
    /* Size and time of a 20-second take (synthetic singing; size given per minute). */
    const long = voice(62, 20, 9);
    const minute = q24(long.audio);
    const t0 = performance.now();
    const t = await m.saveTake(A, { session: created.id, track: bassId, channels: [minute], sr: SR, at: 0, latencyMs: 9.8, driftPpm: 0, device }, opts);
    const ms = performance.now() - t0;
    const bytes = A.files.get(t.doc.file.file).size;
    row(`take file size per minute (48 kHz mono 24-bit, ${codecName === 'flac' ? 'FLAC' : 'WAV stand-in'})`, bytes / (minute.length / SR / 60) / 1e6, 'MB', 'WAV 8.6 MB; FLAC about half', null);
    row('saving a take, per minute of audio (encode + upload + write, in memory)', ms / (minute.length / SR / 60), 'ms', '', null);
    await m.deleteTake(A, t.id);
    const gone = !A.files.has(t.doc.file.file) && m.studioIndex(A).takes.get(t.id) === undefined && !m.studioIndex(A).tracks.get(bassId).doc.takes.includes(t.id);
    row('deleting a take removes its file and its lane', gone ? 'yes' : 'no', '', 'yes', gone);
  }

  /* -- the analysis cache ------------------------------------------------------------------------------------------------------ */
  const LONG_S = 20;
  const analysis = makeAnalysis(m, voice(64, LONG_S, 11), LONG_S);
  {
    const t0 = performance.now();
    const saved = await m.saveAnalysis(A, takeIds[0], analysis);
    const ms = performance.now() - t0;
    const bytes = A.files.get(saved.analysis.file.file).size;
    const raw = JSON.stringify(analysis, (_k, v) => (ArrayBuffer.isView(v) ? Array.from(v) : v)).length;
    const back = await m.decodeAnalysis(new Uint8Array(await A.files.get(saved.analysis.file.file).arrayBuffer()));
    const exact = same(analysis, back);
    row('analysis cache round trip: typed arrays and numbers bit-exact (NaN, -0, Infinity kept)', exact ? 'equal' : 'differ', '', 'equal', exact);
    row('analysis cache file per minute of take (gzip, byte-shuffled)', bytes / 1024 * 60 / LONG_S, 'KiB', `plain JSON ${Math.round(raw / 1024 * 60 / LONG_S)} KiB`, null);
    row('analysis cache: save time per minute of take', ms * 60 / LONG_S, 'ms', '', null);
    const take = m.studioIndex(A).takes.get(takeIds[0]).doc;
    const ok = await m.loadAnalysis(A, take, m.ANALYSIS_VERSION);
    const stale = await m.loadAnalysis(A, take, m.ANALYSIS_VERSION + 1);
    const none = await m.loadAnalysis(A, m.studioIndex(A).takes.get(takeIds[1]).doc, m.ANALYSIS_VERSION);
    /* A broken file (never opened in this tab): recompute, not a failure. */
    A.files.set('corrupt-file', new Blob([new Uint8Array([0x1f, 0x8b, 1, 2, 3])]));
    const unreadable = await m.loadAnalysis(A, { ...take, analysis: { ...take.analysis, file: { ...take.analysis.file, file: 'corrupt-file' } } }, m.ANALYSIS_VERSION);
    A.files.delete('corrupt-file');
    const okAll = ok.state === 'ok' && same(ok.analysis, analysis) && stale.state === 'recompute' && stale.reason === 'version' && none.state === 'recompute' && none.reason === 'missing' && unreadable.state === 'recompute' && unreadable.reason === 'unreadable';
    row('analysis cache: same version → cached; other version / none / broken → recompute', `${ok.state}; ${stale.state}:${stale.reason}; ${none.reason}; ${unreadable.reason}`, '', 'ok; version; missing; unreadable', okAll);
  }

  /* -- the render cache --------------------------------------------------------------------------------------------------------- */
  {
    const keyA = m.renderKey({ v: 1, notes: { t1: { centerOffsetCents: -12, driftScale: 0.5 } }, regions: [] }, 'A', 1);
    const keyB = m.renderKey({ regions: [], notes: { t1: { driftScale: 0.5, centerOffsetCents: -12 } }, v: 1 }, 'A', 1);
    const keyC = m.renderKey({ v: 1, notes: { t1: { centerOffsetCents: -11 } }, regions: [] }, 'A', 1);
    const keyD = m.renderKey({ v: 1, notes: { t1: { centerOffsetCents: -12, driftScale: 0.5 } }, regions: [] }, 'B', 1);
    row('render key: same edits in another key order → same; other edits or tier → other', keyA === keyB && keyA !== keyC && keyA !== keyD ? 'yes' : 'no', '', 'yes', keyA === keyB && keyA !== keyC && keyA !== keyD);
    const filesBefore = A.files.size;
    const keys = [];
    for (let i = 0; i < 5; i++) {
      const key = m.renderKey({ v: 1, notes: { t1: { centerOffsetCents: i } }, regions: [] }, 'A', 1);
      keys.push(key);
      await m.keepRender(A, takeIds[1], key, { channels: [audios[1]], sr: SR }, opts);
    }
    const take = m.studioIndex(A).takes.get(takeIds[1]).doc;
    const kept = (take.renders ?? []).map((r) => r.key);
    const ok = kept.join() === [keys[4], keys[3], keys[2]].join() && A.files.size === filesBefore + 3 && m.findRender(take, keys[0]) === null;
    row('render cache: 5 renders of a take → the 3 newest kept, 2 files removed', `${kept.length} kept, +${A.files.size - filesBefore} files`, '', '3 kept, +3 files', ok);
    const back = await m.loadRender(A, take, keys[4], opts);
    row('render cache: a kept render plays back as stored', back !== null && back.channels[0].length === audios[1].length ? 'yes' : 'no', '', 'yes', back !== null && back.channels[0].length === audios[1].length);
    const dropped = await m.dropRenders(A);
    row('render cache dropped at once (renders are only a cache)', dropped, 'files', '3', dropped === 3 && A.files.size === filesBefore);
  }

  /* -- undo history: 300 steps ------------------------------------------------------------------------------------------------- */
  {
    const states = [m.EMPTY_EDITS];
    for (let i = 1; i <= 300; i++) {
      const prev = states[i - 1];
      const note = `t${i % 37}`;
      let next = { ...prev, notes: { ...prev.notes, [note]: { ...(prev.notes[note] ?? {}), centerOffsetCents: Math.round(Math.sin(i) * 300) / 10, byHand: true } } };
      if (i % 50 === 0) next = { ...next, regions: [...next.regions, { id: `r${i}`, from: i / 10, to: i / 10 + 0.4, sibilanceDb: -3 }] };
      if (i % 97 === 0) { const { [`t${(i + 5) % 37}`]: _gone, ...notes } = next.notes; next = { ...next, notes }; }
      if (i === 120) next = { ...next, warp: { source: [0, 1, 2], target: [0, 1.02, 2.01] } };
      if (i === 240) { const { warp: _w, ...rest } = next; next = rest; }
      states.push(next);
    }
    const past = states.slice(0, 250), present = states[250], future = states.slice(251).reverse();
    await m.saveEdits(A, takeIds[2], present, { past, future });
    const reloaded = await reload(A);
    const h = m.loadHistory(reloaded, takeIds[2]);
    const exact = h.past.length === 250 && h.future.length === 50 && same(h.present, present) && h.past.every((s, i) => m.canonicalJson(s) === m.canonicalJson(past[i])) && h.future.every((s, i) => m.canonicalJson(s) === m.canonicalJson(future[i]));
    row('undo history: 300 steps saved and restored exactly (250 undo, 50 redo)', exact ? 'equal' : 'differ', '', 'equal', exact);
    const hid = m.studioIndex(A).histories.get(takeIds[2]);
    const bytes = m.docBytes(A.own(hid).data);
    const whole = JSON.stringify(states).length;
    row('undo history entry, 300 steps (as stored, JSON before sealing)', bytes / 1024, 'KiB', `whole lists ${Math.round(whole / 1024)} KiB; entry max 4 MiB`, bytes < m.ENTRY_MAX);
    row('undo history: bytes per step', (bytes - m.docBytes(states[0])) / 300, 'B', '', null);
    const folded = m.encodeHistory('x', 'y', present, { past, future }, 8 * 1024);
    const back = m.decodeHistory(folded);
    const okFold = m.docBytes(folded) <= 8 * 1024 && same(back.present, present) && back.future.length === 50 && back.past.length < 250 && back.past.every((s, i) => m.canonicalJson(s) === m.canonicalJson(past[250 - back.past.length + i]));
    row('undo history over the entry limit: oldest steps folded, present and redo kept', `${back.past.length} undo left in 8 KiB`, '', 'present + 50 redo kept', okFold);
    /* Debounced saving: three quick changes, one write. */
    const keeper = new m.HistoryKeeper(A, takeIds[3], 60_000);
    const rev = A.revision;
    keeper.schedule(states[1], { past: [states[0]], future: [] });
    keeper.schedule(states[2], { past: [states[0], states[1]], future: [] });
    keeper.schedule(states[3], { past: [states[0], states[1], states[2]], future: [] });
    await keeper.flush();
    const writes = A.revision - rev;
    const h3 = m.loadHistory(A, takeIds[3]);
    const okKeep = writes === 1 && h3.past.length === 3 && same(h3.present, states[3]) && same(m.studioIndex(A).takes.get(takeIds[3]).doc.edits, states[3]);
    row('debounced history saving: 3 quick changes → 1 write (take + history together)', `${writes} write(s)`, '', '1', okKeep);
    /* Another device changed the edits without the history: its states stay as undo steps. */
    await m.updateTake(A, takeIds[3], { edits: states[10] });
    const h4 = m.loadHistory(A, takeIds[3]);
    row('history whose present differs from the take: kept as undo before the take’s edits', h4.past.length === 4 && same(h4.present, states[10]) && h4.future.length === 0 ? 'yes' : 'no', '', 'yes', h4.past.length === 4 && same(h4.present, states[10]) && h4.future.length === 0);
  }

  /* -- the score, room tone and "recordings in the Cantorium" ------------------------------------------------------------------- */
  const L = new m.FileStore('library-l', 'area-a');
  const piece = await L.save({ kind: 'work', data: { workType: 'piece', title: 'To był on' } });
  const score = await L.save({ kind: 'work', data: { workType: 'score', title: 'To był on', piece: piece.id } });
  {
    const xml = new File(['<?xml version="1.0"?><score-partwise version="4.0"><part-list/></score-partwise>'], 'to-byl-on.musicxml', { type: 'application/vnd.recordare.musicxml+xml' });
    await m.attachScore(A, created.id, xml, { from: 'library', library: { libraryId: L.libraryId, entryId: score.id, fileId: 'f-1', version: '2026-12-01' } });
    await m.setRoomTone(A, created.id, { channels: [q24(new Float32Array(3 * SR).map((_, i) => 1e-4 * Math.sin(i)))], sr: SR, noiseDb: -78 }, opts);
    const refs = m.recordingsOf([A], score.id);
    const s = m.studioIndex(A).sessions.get(created.id).doc;
    const ok = refs.length === 1 && refs[0].session === created.id && refs[0].tracks === 3 && refs[0].takes === 4 && s.score.sha256.length === 64
      && m.onCurrentScore(refs[0], { fileId: 'f-1' }) && !m.onCurrentScore(refs[0], { fileId: 'f-2', sha256: '00' }) && m.recordingsOf([A], piece.id).length === 0;
    row('a score work’s "recordings in the Cantorium": its session, computed (nothing stored on the Library side)', `${refs.length} session, ${refs[0]?.takes} takes`, '', '1 session, 4 takes', ok);
  }

  /* -- the rest of the session API: score and room tone back, tracks added/moved, mix, voices, list rows, export names ------------ */
  {
    const s = m.studioIndex(A).sessions.get(created.id).doc;
    const xmlBack = await (await m.loadScoreFile(A, s.score)).text();
    const tone = await m.loadRoomTone(A, s, opts);
    const filesOk = xmlBack.startsWith('<?xml') && xmlBack.includes('score-partwise') && tone !== null && tone.channels[0].length === 3 * SR && s.roomTone?.noiseDb === -78;
    row('score file and room tone read back as stored', filesOk ? 'yes' : 'no', '', 'yes', filesOk);

    const extra = await m.addTrack(A, created.id, { name: 'Descant', role: 'harmony' }, 1);
    const names = () => m.sessionTracks(A, created.id).map((t) => t.doc.name).join();
    const added = names();
    await m.moveTrack(A, extra, 3);
    const moved = names();
    await m.removeTrack(A, extra);
    const mix = m.sessionMix(A, created.id);
    await m.saveMix(A, { ...mix.doc, bus: { ...mix.doc.bus, gainDb: -1.5 } });
    const mixOk = m.sessionMix(A, created.id).id === mix.id && m.sessionMix(A, created.id).doc.bus.gainDb === -1.5;
    await m.saveMix(A, mix.doc);
    const tracksOk = added === 'Lead,Descant,Harmony,Bass' && moved === 'Lead,Harmony,Bass,Descant' && names() === 'Lead,Harmony,Bass' && mixOk;
    row('tracks added at a place, moved, removed; the mix saved over the same entry', tracksOk ? 'yes' : `${added} → ${moved} → ${names()}`, '', 'yes', tracksOk);

    const second = await m.saveVoice(A, { v: 1, name: 'Alto', tendencies: [], strengths: { center: 0.5, drift: 0.5, timing: 0.5, leveling: 0.5 }, takes: 0 });
    await m.updateTrack(A, harmId, { voice: second });
    const listed = m.studioVoices(A).map((v) => v.doc.name).join();
    await m.removeVoice(A, second);
    const voicesOk = listed === 'Alto,Celebrant' && m.studioVoices(A).length === 1 && m.studioIndex(A).tracks.get(harmId).doc.voice === undefined;
    row('voice profiles listed by name; removing one clears it from its tracks', voicesOk ? 'yes' : listed, '', 'yes', voicesOk);

    await m.updateSession(A, created.id, { number: 'Nr  2 ' });
    const rows = m.sessionRows(A);
    const grouped = m.groupSessions(rows);
    await m.updateSession(A, created.id, { number: 'Nr 2' });
    const rowsOk = rows.length === 1 && rows[0].tracks === 3 && rows[0].takes === 4 && grouped.length === 1 && grouped[0].work === 'Musical' && grouped[0].numbers[0].number === 'Nr 2';
    row('the studio list: one row per session with its tracks and takes, grouped', rowsOk ? `${rows[0].tracks} tracks, ${rows[0].takes} takes` : 'no', '', '3 tracks, 4 takes', rowsOk);

    const index = m.studioRefIndex([A]);
    const named = m.exportName('Zdrowaś Maryjo — Nr 2 / próba', 'zip');
    const read = m.readSessionExport(m.sessionJsonText(m.exportSession(A, created.id).doc));
    let notSession = '';
    try { m.readSessionExport('{"format":"something.else"}'); } catch (e) { notSession = e.code ?? String(e); }
    const miscOk = (index.get(score.id) ?? []).length === 1 && named === 'Zdrowas-Maryjo-Nr-2-proba.zip' && Object.keys(read.tracks).length === 3 && Object.keys(read.takes).length === 4 && notSession === 'notSession';
    row('score index for the Library, export file name, export read back (other formats refused)', miscOk ? 'yes' : `${named}; ${notSession}`, '', 'yes', miscOk);
  }

  /* -- grouping for the list ----------------------------------------------------------------------------------------------------- */
  {
    const r = (work, number, at) => ({ id: `${work}-${number}-${at}`, doc: { v: 1, title: 'x', mode: 'free', settings: {}, tracks: [], ...(work === null ? {} : { work }), ...(number === null ? {} : { number }) }, tracks: 0, takes: 0, updatedAt: at });
    const groups = m.groupSessions([r('Musical', 'Nr 10', '1'), r('musical ', 'Nr 2', '2'), r(null, null, '3'), r('Musical', 'Nr 2', '4'), r('Antyfony', null, '5'), r('Musical', null, '6')]);
    const shape = groups.map((g) => `${g.work ?? '-'}:${g.numbers.map((n) => `${n.number ?? '-'}(${n.sessions.map((s) => s.updatedAt).join('')})`).join(',')}`).join(' | ');
    const want = 'Antyfony:-(5) | Musical:-(6),Nr 2(42),Nr 10(1) | -:-(3)';
    row('sessions grouped by work and number (natural order, newest first)', shape === want ? 'as expected' : shape, '', want, shape === want);
  }

  /* -- JSON and ZIP: export → import into a second studio → same structure ------------------------------------------------------- */
  {
    const B = new m.FileStore('studio-b', 'area-b');
    const { doc } = m.exportSession(A, created.id);
    const jsonOnly = await m.importSession(B, m.sessionJsonText(doc));
    const jsonOk = jsonOnly.takes === 0 && jsonOnly.tracks === 3 && jsonOnly.warnings.filter((w) => w.code === 'takeWithoutAudio').length === 4
      && m.sessionTracks(B, jsonOnly.session).every((t) => t.doc.takes.length === 0 && t.doc.comp === undefined && t.doc.active === undefined);
    row('JSON alone → import: the structure, takes left out with a warning each', `${jsonOnly.tracks} tracks, ${jsonOnly.takes} takes, ${jsonOnly.warnings.length} warnings`, '', '3 tracks, 0 takes', jsonOk);

    const t0 = performance.now();
    const zip = await m.sessionZip(A, created.id);
    const C = new m.FileStore('studio-c', 'area-c');
    const imported = await m.importSessionZip(C, zip);
    const ms = performance.now() - t0;
    const again = m.exportSession(C, imported.session);
    const strip = (d) => ({ ...d, exportedAt: '' });
    const sameDoc = m.canonicalJson(strip(doc)) === m.canonicalJson(strip(again.doc));
    let sameFiles = again.files.size === m.exportSession(A, created.id).files.size;
    for (const [path, ref] of m.exportSession(A, created.id).files) {
      const a = new Uint8Array(await A.files.get(ref.file).arrayBuffer());
      const other = again.files.get(path);
      const b = other === undefined ? new Uint8Array(0) : new Uint8Array(await C.files.get(other.file).arrayBuffer());
      sameFiles &&= a.length === b.length && a.every((x, i) => x === b[i]);
    }
    const ids = new Set([imported.session, ...m.sessionTracks(C, imported.session).map((t) => t.id)]);
    const newIds = ![...ids].some((id) => A.own(id) !== undefined);
    row('ZIP export → import into a second studio: same documents (ids renamed)', sameDoc ? 'equal' : 'differ', '', 'equal', sameDoc && newIds && imported.takes === 4 && imported.warnings.length === 0);
    row('ZIP export → import: every file bit-for-bit (takes, analysis, room tone, score)', sameFiles ? `${again.files.size} equal` : 'differ', '', 'equal', sameFiles && again.files.size === 7);
    row('ZIP export + import of the session (in memory)', ms, 'ms', `ZIP ${Math.round(zip.size / 1024)} KiB`, null);
    const h = m.loadHistory(C, m.trackTakes(C, m.sessionTracks(C, imported.session)[1].id)[0].id);
    row('import keeps the undo histories', h.past.length === 250 && h.future.length === 50 ? 'yes' : 'no', '', 'yes', h.past.length === 250 && h.future.length === 50);
    /* Every take says the written voice, the singer and the octave, also after export and import as JSON. */
    {
      const D = new m.FileStore('studio-d', 'area-d'), part = { partId: 'P1', voice: '1' };
      const anna = await m.saveVoice(D, { v: 1, name: 'Anna', tendencies: [], strengths: { center: 0.7, drift: 0.3, timing: 0.5, leveling: 0.5 }, takes: 0 });
      const michal = await m.saveVoice(D, { v: 1, name: 'Michał', tendencies: [], strengths: { center: 0.7, drift: 0.3, timing: 0.5, leveling: 0.5 }, takes: 0 });
      const s = await m.createSession(D, { title: 'Dwa wiersze', mode: 'free', tracks: [{ name: 'S', role: 'lead', part, voice: michal, transpose: -12 }, { name: 'S', role: 'lead', part, voice: anna }] });
      for (const track of [s.tracks[0], s.tracks[0], s.tracks[1]]) await m.saveTake(D, { session: s.id, track, channels: [audios[0].slice(0, SR)], sr: SR, at: 0, latencyMs: 0, driftPpm: 0, device }, opts);
      /* The row changes afterwards: its takes keep theirs. */
      await m.updateTrack(D, s.tracks[0], { transpose: 0 });
      const E = new m.FileStore('studio-e', 'area-e'), back = await m.importSessionZip(E, await m.sessionZip(D, s.id));
      const say = (st, id) => m.sessionTracks(st, id).flatMap((t) => m.trackTakes(st, t.id).map((x) => `${x.doc.sung?.part?.partId}/${x.doc.sung?.part?.voice} ${m.studioIndex(st).voices.get(x.doc.sung?.voice)?.doc.name} ${x.doc.sung?.transpose}`)).join('; ');
      const was = say(D, s.id), is = say(E, back.session);
      row('export and import: every take says voice, singer and octave (the row changed since)', is, '', 'P1/1 Michał -12 twice; P1/1 Anna 0', was === is && is === 'P1/1 Michał -12; P1/1 Michał -12; P1/1 Anna 0');
    }
    /* Two singers on one voice, both finished: one file each, equally long; one more correction, and the row says so. */
    {
      const D = new m.FileStore('studio-f', 'area-f'), part = { partId: 'P1', voice: '1' };
      const s = await m.createSession(D, { title: 'Dwoje', mode: 'free', tracks: [{ name: 'S', role: 'lead', part, transpose: -12 }, { name: 'S', role: 'lead', part }] });
      const [low, high] = s.tracks, tone = (seconds, hz) => q24(Float32Array.from({ length: Math.round(seconds * SR) }, (_, i) => 0.2 * Math.sin((2 * Math.PI * hz * i) / SR)));
      const a = await m.saveTake(D, { session: s.id, track: low, channels: [tone(4, 220)], sr: SR, at: -0.25, latencyMs: 0, driftPpm: 0, device }, opts);
      const b = await m.saveTake(D, { session: s.id, track: low, channels: [tone(4, 330)], sr: SR, at: 0.5, latencyMs: 0, driftPpm: 0, device }, opts);
      const c = await m.saveTake(D, { session: s.id, track: high, channels: [tone(9.3, 440)], sr: SR, at: 0.1, latencyMs: 0, driftPpm: 0, device }, opts);
      await m.updateTrack(D, low, { comp: { segments: [{ take: a.id, from: 0, to: 2, fadeMs: 0 }, { take: b.id, from: 2, to: 4.4, fadeMs: 20 }] } });
      const render = async (id) => { const t = m.studioIndex(D).takes.get(id).doc, x = await m.loadTakeAudio(D, t, opts); return { audio: x.channels[0], sr: x.sr, at: t.at }; };
      const state = (id) => m.finishedState(m.studioIndex(D), id).kind, was = state(low), input = { render, songEnd: null, codec };
      const one = await m.finishVoice(D, low, input), first = await m.finishedAudio(D, one, codec);
      await m.finishVoice(D, high, input);
      const docs = () => s.tracks.map((id) => m.studioIndex(D).tracks.get(id).doc.finished), now = docs(), xs = await Promise.all(now.map((f) => m.finishedAudio(D, f, codec)));
      const freq = (x, at) => { const i = Math.round((at + 1) * SR); let n = 0; for (let k = i; k < i + SR / 2; k++) if (x[k] <= 0 && x[k + 1] > 0) n += 1; return n * 2; };
      const grown = first.every((v, i) => v === xs[0][i]) && xs[0].slice(first.length).every((v) => v === 0);
      row('two singers on one voice, both finished: one file each, from the same moment, equally long', `${xs.map((x) => (x.length / SR).toFixed(2)).join(' s, ')} s from ${now.map((f) => f.from).join(', ')}`, '', 'the same twice; the shorter one only longer by silence', xs[0].length === xs[1].length && now[0].from === now[1].from && now[0].to === now[1].to && grown);
      row('the finished voice is the chosen version: takes, cut and place', `${freq(xs[0], 1)} Hz, ${freq(xs[0], 3)} Hz, ${freq(xs[1], 3)} Hz`, '', '220, 330, 440 Hz', Math.abs(freq(xs[0], 1) - 220) <= 2 && Math.abs(freq(xs[0], 3) - 330) <= 2 && Math.abs(freq(xs[1], 3) - 440) <= 2);
      const done = state(low);
      await m.updateTake(D, a.id, { edits: { v: 1, notes: { n1: { centerOffsetCents: -20 } }, regions: [] } });
      const after = state(low), other = state(high);
      const E = new m.FileStore('studio-g', 'area-g'), back = await m.importSessionZip(E, await m.sessionZip(D, s.id)), there = m.sessionTracks(E, back.session).map((t) => m.finishedState(m.studioIndex(E), t.id).kind).join(', ');
      const filesBefore = D.files.size;
      await m.finishVoice(D, low, input);
      row('in work → finished → one more correction → changed since then → renewed; the old file is gone', `${was} → ${done} → ${after} (the other: ${other}) → ${state(low)}; ${D.files.size - filesBefore} files more`, '', 'work → finished → changed (finished) → finished; 0', was === 'work' && done === 'finished' && after === 'changed' && other === 'finished' && state(low) === 'finished' && D.files.size === filesBefore);
      row('export and import keep the finished voices and what they are', there, '', 'changed, finished', there === 'changed, finished');
      const takesKept = m.trackTakes(D, low).length === 2;
      await m.removeTrack(D, low);
      row('the takes stay; a deleted row takes its finished file along', takesKept && !D.files.has(m.studioIndex(D).tracks.get(high).doc.finished.file.file + 'x') ? `${D.files.size} files` : 'no', '', '2 (one take, one finished voice)', takesKept && D.files.size === 2);
    }
    let refused = '';
    try { await m.importSession(C, { format: 'recreatio.cantorium.session', version: 99, session: {} }); } catch (e) { refused = e.code ?? String(e); }
    row('a newer export version is refused, not guessed', refused, '', 'newerFormat', refused === 'newerFormat');
  }

  /* -- a take recovered after a crash --------------------------------------------------------------------------------------------- */
  {
    const takeId = m.newId();
    const audio = q24(voice(55, 4, 21).audio);
    /* The engine's shape (engine/recovery.ts RecordedTake, journal = RecJournal of engine/chunks.ts), a take its tab never finished. */
    const journal = {
      format: 'recreatio.cantorium.rec', v: 1, seq: 7, takeId, sr: SR, channels: 1, inputChannels: [0], chunkFrames: SR, device, latencyMs: 10.4,
      driftPpm: 1.2, session: created.id, track: bassId, started: '2026-12-25T09:30:00.000Z', startFrame: 4800, startAt: 0.1, chunks: 4,
      frames: audio.length, dropped: 0, finished: false, updated: '2026-12-25T09:30:04.000Z'
    };
    const recovered = { takeId, channels: [audio], sr: SR, startAt: 0.1, startFrame: 4800, frames: audio.length, latencyMs: 10.4, driftPpm: 0, peakDb: -6, truePeakDb: -5.8, clipped: false, dropped: 0, missing: 0, complete: false, journal };
    const first = await m.saveRecoveredTake(A, recovered, { at: 1.5 }, opts);
    const second = await m.saveRecoveredTake(A, recovered, { at: 1.5 }, opts);
    const back = await m.loadTakeAudio(A, first.take.doc, opts);
    const track = m.studioIndex(A).tracks.get(bassId).doc;
    const ok = first.take.id === takeId && !first.already && second.already && second.take.id === takeId && track.takes.filter((t) => t === takeId).length === 1
      && first.take.doc.latencyMs === 10.4 && first.take.doc.driftPpm === 0 && first.take.doc.peakDb === -6 && first.take.doc.at === 1.5
      && first.take.doc.recordedAt === '2026-12-25T09:30:00.000Z' && track.active !== takeId && back.channels[0].every((x, i) => x === audio[i]);
    row('crash recovery: a recovered take saved as a take (its id, its journal), saving again keeps one', ok ? 'yes' : 'no', '', 'yes', ok);
    /* A cycle take: one take per lane (lanesOfTake), each under a fixed id, so a second try after another crash keeps one of each. */
    const half = audio.length >> 1;
    const lanes = [{ pass: 1, at: 10, channels: [audio.subarray(0, half)] }, { pass: 2, at: 10, channels: [audio.subarray(half)] }];
    const ids = [];
    for (const lane of lanes) ids.push((await m.saveRecoveredTake(A, { ...recovered, channels: lane.channels }, { pass: lane.pass, at: lane.at }, opts)).take.id);
    const again = [];
    for (const lane of lanes) again.push(await m.saveRecoveredTake(A, { ...recovered, channels: lane.channels }, { pass: lane.pass, at: lane.at }, opts));
    const lanesOk = ids[0] !== ids[1] && ids.every((id) => id !== takeId && m.isUuid(id)) && again.every((r, i) => r.already && r.take.id === ids[i])
      && m.studioIndex(A).tracks.get(bassId).doc.takes.filter((t) => ids.includes(t)).length === 2 && ids[0] === m.laneTakeId(takeId.toUpperCase(), 1);
    row('crash recovery of a cycle take: one take per lane, fixed ids, saving again keeps one of each', lanesOk ? 'yes' : 'no', '', 'yes', lanesOk);
  }

  /* -- deleting leaves nothing behind -------------------------------------------------------------------------------------------- */
  {
    const referenced = () => new Set(A.all().flatMap((e) => m.filesOfDoc(e.kind, e.data, A.libraryId).map((f) => f.file)));
    const clean = () => { const r = referenced(); return [...A.files.keys()].every((f) => r.has(f)) && [...r].every((f) => A.files.has(f)); };
    const before = clean();
    await m.removeTrack(A, harmId);
    const afterTrack = clean() && m.sessionTracks(A, created.id).length === 2 && m.sessionMix(A, created.id).doc.tracks[harmId] === undefined;
    await m.deleteSession(A, created.id);
    const empty = A.all().filter((e) => e.kind !== 'voice').length === 0 && A.files.size === 0;
    row('files follow their entries: none orphaned, none missing; track and session delete take all', before && afterTrack && empty ? 'clean' : `before ${before}, track ${afterTrack}, empty ${empty}`, '', 'clean', before && afterTrack && empty);
  }

  /* -- an entry never outgrows its envelope ------------------------------------------------------------------------------------- */
  {
    let code = '';
    try { m.saveOf('x', 'take', { blob: 'x'.repeat(m.ENTRY_MAX + 1) }); } catch (e) { code = e.code ?? String(e); }
    row('a document over one envelope (4 MiB) is refused before sending', code, '', 'tooBig', code === 'tooBig');
  }
  return rows;
}

/* -- helpers ------------------------------------------------------------------------------------------------------------------ */

/** A 24-bit PCM WAV codec for the test while agent "codec"'s FLAC is not built (same interface as `FLAC_CODEC`). */
function wavStandIn() {
  return {
    mime: 'audio/wav', ext: 'wav',
    async encode(channels, sr) {
      const n = channels[0].length, c = channels.length;
      const out = new Uint8Array(44 + n * c * 3);
      const v = new DataView(out.buffer);
      const text = (at, s) => { for (let i = 0; i < s.length; i++) out[at + i] = s.charCodeAt(i); };
      text(0, 'RIFF'); v.setUint32(4, 36 + n * c * 3, true); text(8, 'WAVE'); text(12, 'fmt ');
      v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, c, true); v.setUint32(24, sr, true); v.setUint32(28, sr * c * 3, true); v.setUint16(32, c * 3, true); v.setUint16(34, 24, true);
      text(36, 'data'); v.setUint32(40, n * c * 3, true);
      let at = 44;
      for (let i = 0; i < n; i++) for (let k = 0; k < c; k++) {
        const s = Math.max(-8388608, Math.min(8388607, Math.round(channels[k][i] * 8388608)));
        out[at++] = s & 255; out[at++] = (s >> 8) & 255; out[at++] = (s >> 16) & 255;
      }
      return out;
    },
    async decode(bytes) {
      const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      const c = v.getUint16(22, true), sr = v.getUint32(24, true), n = v.getUint32(40, true) / (3 * c);
      const channels = Array.from({ length: c }, () => new Float32Array(n));
      let at = 44;
      for (let i = 0; i < n; i++) for (let k = 0; k < c; k++) {
        let s = bytes[at] | (bytes[at + 1] << 8) | (bytes[at + 2] << 16);
        if (s & 0x800000) s -= 0x1000000;
        channels[k][i] = s / 8388608;
        at += 3;
      }
      return { sr, bits: 24, channels };
    }
  };
}

/** Deep equality: numbers by Object.is (NaN = NaN, -0 ≠ 0), typed arrays byte for byte. */
function same(a, b) {
  if (typeof a === 'number' || typeof b === 'number') return Object.is(a, b);
  if (ArrayBuffer.isView(a) || ArrayBuffer.isView(b)) {
    if (!ArrayBuffer.isView(a) || !ArrayBuffer.isView(b) || a.constructor !== b.constructor || a.byteLength !== b.byteLength) return false;
    const x = new Uint8Array(a.buffer, a.byteOffset, a.byteLength), y = new Uint8Array(b.buffer, b.byteOffset, b.byteLength);
    for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return false;
    return true;
  }
  if (Array.isArray(a) || Array.isArray(b)) return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => same(x, b[i]));
  if (a !== null && b !== null && typeof a === 'object' && typeof b === 'object') {
    const ka = Object.keys(a).filter((k) => a[k] !== undefined).sort(), kb = Object.keys(b).filter((k) => b[k] !== undefined).sort();
    return ka.join('\u0000') === kb.join('\u0000') && ka.every((k) => same(a[k], b[k]));
  }
  return a === b;
}

/**
 * A `TakeAnalysis` of the shape analysis writes, from a synthetic voice: the true pitch track (NaN where unvoiced), frame features from
 * the audio, notes, shapes, measures and suggestions — with NaN, -0 and Infinity in the JSON part on purpose.
 */
function makeAnalysis(m, synth, seconds) {
  const hop = 0.005, sr = 48000, n = Math.ceil(seconds / hop);
  const cents = new Float32Array(n), voiced = new Float32Array(n), conf = new Float32Array(n);
  const f = (k) => new Float32Array(n);
  const rmsDb = f(), peakDb = f(), flatness = f(), zcr = f(), hf = f(), sibDb = f(), lowDb = f(), flux = f(), onset = f();
  const cls = new Uint8Array(n);
  const step = Math.round(hop * sr);
  for (let i = 0; i < n; i++) {
    const c = synth.truth.cents[i] ?? NaN;
    cents[i] = c;
    voiced[i] = Number.isNaN(c) ? 0.02 : 0.97;
    conf[i] = Number.isNaN(c) ? 0.1 : 0.9 + 0.05 * Math.sin(i / 7);
    let sum = 0, peak = 0;
    for (let j = i * step; j < Math.min(synth.audio.length, (i + 1) * step); j++) { const x = synth.audio[j]; sum += x * x; peak = Math.max(peak, Math.abs(x)); }
    rmsDb[i] = 10 * Math.log10(sum / step + 1e-12);
    peakDb[i] = 20 * Math.log10(peak + 1e-9);
    flatness[i] = Number.isNaN(c) ? 0.6 : 0.05;
    zcr[i] = Number.isNaN(c) ? 3000 : 400;
    hf[i] = Number.isNaN(c) ? 0.3 : 0.04;
    sibDb[i] = -30 + 3 * Math.sin(i / 11);
    lowDb[i] = -20 + 2 * Math.cos(i / 13);
    flux[i] = Math.abs(Math.sin(i / 3)) * 2;
    onset[i] = Math.min(1, flux[i] / 2);
    cls[i] = Number.isNaN(c) ? (rmsDb[i] < -60 ? 0 : 2) : 1;
  }
  const notes = synth.truth.vowelOnsets.map((start, i) => ({ id: `f${i}`, target: null, pre: synth.truth.preOnsets[i], start, end: synth.truth.ends[i], stable: [start + 0.08, synth.truth.ends[i] - 0.05], confidence: 0.9, ...(i % 9 === 0 ? { review: true } : {}) }));
  return {
    v: m.ANALYSIS_VERSION, sr, duration: seconds,
    f0: { hop, a4: 440, cents, voiced, conf, source: 'pyin' },
    features: { hop, rmsDb, peakDb, flatness, zcr, hf, sibDb, lowDb, flux, onset, cls },
    align: { notes, missing: [], confidence: 0.92, method: 'free' },
    shapes: notes.map((nt, i) => ({ id: nt.id, center: synth.truth.centers[i], driftRange: 6.5, sag: -0, vibrato: i % 4 === 0 ? null : { rate: 5.5, extent: 50, regularity: 0.9, onset: 0.12 }, fineRms: 2.1, into: { kind: 'scoop', start: nt.start, end: nt.start + 0.06, depth: -35 }, out: { kind: 'none', start: nt.end, end: nt.end, depth: 0 }, levelDb: -18 })),
    measures: notes.map((nt, i) => ({ id: nt.id, pitchError: i % 5 === 0 ? null : 3.5, driftRange: 6.5, sag: -1, onsetMs: i % 7 === 0 ? NaN : 12, onsetBeats: null, endMs: Infinity, levelDb: -0 })),
    suggestions: notes.slice(0, 20).map((nt, i) => ({ id: `pitch:${nt.id}`, note: nt.id, kind: 'pitch', strength: i % 2 === 0 ? 'mild' : 'clear', confidence: 0.8, reason: { key: 'flat', values: { cents: 14, $weird: 'kept' } }, edit: { centerOffsetCents: 14 }, at: nt.start, size: 14 })),
    key: null,
    timing: { pyin: 812.5, align: 40.25 }
  };
}
