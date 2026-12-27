/**
 * 2026-12-27 — VOICES IN THE LIBRARY, CHECKED (area `voices` of `app-cantorium-check.mjs`; `store/publish.ts`, `library/voices/`): one recording per
 * song with one line per track, a line replaced, its files gone; a voice moved to another circle and back, standing once every time; the
 * order of the two circles when the first one was the narrower; who may be heard by everybody and under which name; what a reader without an
 * account keeps; one singer taken out again. Studios and Libraries in memory (`MemoryStore`), the service's list of voices as a stand-in
 * (`backend/Api.Tests/VoiceChecks.cs` checks the real one); short tones, no recordings.
 */

/** A studio or a Library in memory that keeps files, for the page of a check (`MemoryStore` is imported there). */
export const FILE_STORE = `export class FileStore extends MemoryStore {
      files = new Map();
      async upload(file) {
        const id = crypto.randomUUID();
        this.files.set(id, new Blob([await file.arrayBuffer()], { type: file.type }));
        return { file: id, type: file.type.startsWith('audio/') ? 'audio' : 'document', name: file.name, mime: file.type, library: this.libraryId };
      }
      async fileBlob(ref) { return this.files.get(ref.file) ?? null; }
      async removeFiles(files) { for (const f of files) if ((f.library ?? this.libraryId) === this.libraryId) this.files.delete(f.file); }
      /* As the service moves an entry: its id stays, its own files go along. */
      async moveTo(id, target, as) {
        const entry = this.own(id), had = JSON.stringify(entry.data);
        let text = JSON.stringify(as?.data ?? entry.data);
        for (const [file, blob] of [...this.files]) if (had.includes(file) && text.includes(file)) {
          const copy = await target.upload(new File([blob], 'x', { type: blob.type }));
          text = text.replaceAll(file, copy.file).replaceAll('"library":"' + this.libraryId + '"', '"library":"' + target.libraryId + '"');
          this.files.delete(file);
        }
        await this.remove(id);
        return { entry: await target.save({ id, kind: as?.kind ?? entry.kind, data: JSON.parse(text) }), keyChanged: false, pinned: 0 };
      }
    }`;

export async function run(kit) {
  const S = `${kit.APP}cantorium/store/`;
  const m = await kit.bundle(`
    export * from '${S}docs';
    export * from '${S}sessions';
    export * from '${S}takes';
    export * from '${S}finished';
    export * from '${S}publish';
    export { FLAC_CODEC } from '${S}audio';
    export { encodeFlac, decodeFlac } from '${kit.APP}cantorium/dsp/codec/flac';
    export { exportSession, importSessionZip, sessionZip } from '${S}studioJson';
    export { mayStandThere } from '${kit.APP}library/voices/consent';
    export { addedLines, linesOf, rowsOf, shownToVisitors, voiceFilesOf } from '${kit.APP}library/voices/lines';
    import { ADDITION_KIND } from '${kit.APP}library/additions';
    import { MemoryStore } from '${kit.APP}cogita/memoryBase';
    export { ADDITION_KIND };

    ${FILE_STORE}
  `, 'voices');
  const rows = [], row = (name, value, limit, ok) => rows.push(kit.row('voices', name, value, '', limit, ok));
  const SR = 48000, codec = m.FLAC_CODEC, opts = { codec };

  /* The service's list (0162): who said yes to which file, and the files taken away again. */
  const list = [], realFetch = globalThis.fetch;
  const libraries = new Map();
  globalThis.fetch = async (url, init = {}) => {
    const at = String(url), body = init.body === undefined ? null : JSON.parse(init.body), answer = (x) => new Response(JSON.stringify(x), { status: 200, headers: { 'content-type': 'application/json' } });
    const lib = /library\/([^/]+)\/voices$/.exec(at)?.[1];
    if (at.endsWith('/voices/withdraw')) {
      const gone = list.filter((x) => x.singer === body.singer);
      for (const x of gone) libraries.get(x.library).files.delete(x.file);
      for (let i = list.length - 1; i >= 0; i -= 1) if (gone.some((g) => g.file === list[i].file)) list.splice(i, 1);
      return answer({ files: gone.map((x) => ({ libraryId: x.library, fileId: x.file })) });
    }
    if (lib !== undefined && init.method === 'POST') { for (const file of body.files) list.push({ library: lib, singer: body.singer, file }); return answer({ ok: true }); }
    if (lib !== undefined) return answer({ voices: list.filter((x) => x.library === lib).map((x) => x.file) });
    return new Response('{}', { status: 404 });
  };

  try {
    const studio = new m.FileStore('studio-v', 'area-choir'), inner = new m.FileStore('lib-choir', 'area-choir'), open = new m.FileStore('lib-open', 'area-open');
    for (const l of [inner, open]) libraries.set(l.libraryId, l);
    const choir = { store: inner, everyone: false, writes: true, home: true }, all = { store: open, everyone: true, writes: true, home: false }, places = [choir, all], wider = (a, b) => a === open && b === inner;
    const profile = (name, extra = {}) => m.saveVoice(studio, { v: 1, name, tendencies: [], strengths: { center: 0.7, drift: 0.3, timing: 0.5, leveling: 0.5 }, takes: 0, ...extra });
    const anna = await profile('Anna Testowa'), piotr = await profile('Piotr'), kid = await profile('Zosia', { child: true });
    const s = await m.createSession(studio, { title: 'Pieśń próbna', mode: 'free', tracks: [
      { name: 'Sopran', role: 'lead', part: { partId: 'P1', voice: '1' }, voice: anna }, { name: 'Alt', role: 'lead', part: { partId: 'P2', voice: '1' }, voice: piotr, transpose: -12 },
      { name: 'Sopran Zosia', role: 'lead', part: { partId: 'P1', voice: '1' }, voice: kid }, { name: 'Bas', role: 'lead' }] });
    const [sop, alt, small, bass] = s.tracks;
    const device = { inputId: 'i', inputLabel: 'I', outputId: 'o', outputLabel: 'O', channel: 0, sampleRate: SR, bufferSize: 128, latencyMs: 0, spreadMs: 0, driftPpm: 0, measuredAt: '2026-12-27T10:00:00Z' };
    const tone = (hz) => Float32Array.from({ length: SR * 2 }, (_, i) => 0.2 * Math.sin((2 * Math.PI * hz * i) / SR));
    const finish = async (id, hz) => {
      const t = await m.saveTake(studio, { session: s.id, track: id, channels: [tone(hz)], sr: SR, at: 0, latencyMs: 0, driftPpm: 0, device }, opts);
      await m.updateTrack(studio, id, { active: t.id });
      return m.finishVoice(studio, id, { songEnd: 4, codec, render: async (k) => { const d = m.studioIndex(studio).takes.get(k).doc, x = await m.loadTakeAudio(studio, d, opts); return { audio: x.channels[0], sr: x.sr, at: d.at }; } });
    };
    for (const [id, hz] of [[sop, 440], [alt, 220], [small, 660], [bass, 110]]) await finish(id, hz);
    const out = (to, tracks, more = {}) => m.publishVoices(studio, to, places, wider, { session: s.id, tracks, unnamed: 'Voice', codec, ...more });
    const session = () => m.studioIndex(studio).sessions.get(s.id).doc;
    const tracks = (store) => store.all().flatMap((e) => m.tracksIn(e).map((i) => ({ entry: e, i })));
    const where = (id) => places.filter((p) => tracks(p.store).some((x) => x.i.id === id)).map((p) => p.store.libraryId).join('+');
    const clean = (store) => { const named = JSON.stringify(store.all().map((e) => e.data)); return [...store.files.keys()].every((f) => named.includes(f)) && store.all().flatMap((e) => m.tracksIn(e)).every((i) => store.files.has(i.file.file) && store.files.has(i.listen.file)); };

    /* -- one recording, one line per track -- */
    const one = await out(choir, [sop, alt]), before = tracks(inner).find((x) => x.i.voice === 'Sopran').i;
    const line = tracks(inner).find((x) => x.i.voice === 'Alt').i;
    row('a line knows its written voice, singer, octave, date and loudness', `${line.voice} ${line.part} ${line.singer} ${line.transpose} ${line.date} ${line.gain} dB, lead ${line.lead} s, ${line.seconds} s`, 'Alt P2/1 Piotr −12', line.part === 'P2/1' && line.singer === 'Piotr' && line.transpose === -12 && /^\d{4}-\d\d-\d\d$/.test(line.date) && line.gain < 0 && line.lead === 1 && line.seconds === 8);
    await finish(sop, 494);
    const two = await out(choir, [sop]), after = tracks(inner).find((x) => x.i.voice === 'Sopran').i;
    row('published twice: still one recording with one line per track; the replaced files are gone', `${inner.all().length} entry, ${tracks(inner).length} lines, ${inner.files.size} files`, '1, 2, 4 (a lossless file and a copy each)', one.entryId === two.entryId && inner.all().length === 1 && tracks(inner).length === 2 && inner.files.size === 4 && before.id === after.id && before.file.file !== after.file.file && !inner.files.has(before.file.file) && clean(inner));
    const mp3 = new Uint8Array(await inner.files.get(after.listen.file).arrayBuffer()), flac = m.decodeFlac(new Uint8Array(await inner.files.get(after.file.file).arrayBuffer()));
    const same = m.decodeFlac(new Uint8Array(await studio.files.get(m.studioIndex(studio).tracks.get(sop).doc.finished.file.file).arrayBuffer()));
    row('the lossless file is the finished voice sample by sample; the copy for listening is MP3 and much smaller', `${flac.channels[0].length} samples; ${Math.round(mp3.length / 1024)} KiB`, 'equal; 128 kbit/s', flac.channels[0].every((x, i) => x === same.channels[0][i]) && mp3[0] === 0xff && mp3.length < 8.2 * 16000);
    const words = JSON.stringify(inner.all().map((e) => e.data));
    row('the Library says nothing about the Cantorium', [s.id, sop, alt, studio.libraryId, anna].some((x) => words.includes(x)) ? 'an id of the studio' : 'nothing', 'nothing', ![s.id, sop, alt, studio.libraryId, anna].some((x) => words.includes(x)));

    /* -- a voice is a person -- */
    const code = async (f) => { try { await f(); return 'went through'; } catch (e) { return e.code ?? e.message; } };
    const refused = await code(() => out(all, [sop]));
    row('without a yes nothing goes to a public area, and nothing is left there', `${refused}; ${open.all().length} entries, ${open.files.size} files`, 'noConsent; 0, 0', refused === 'noConsent' && open.all().length === 0 && open.files.size === 0);
    const agree = async (id, yes, name) => m.saveVoice(studio, { ...m.studioIndex(studio).voices.get(id).doc, consent: { yes, name, at: '2026-12-27T10:00:00Z' } }, id);
    await agree(anna, true, 'first'); await agree(piotr, false, 'none'); await agree(kid, true, 'full');
    const no = await code(() => out(all, [sop, alt])), nobody = await code(() => out(all, [bass]));
    row('a no, and a singer nobody named, stay inside too', `${no}, ${nobody}`, 'noConsent twice', no === 'noConsent' && nobody === 'noConsent' && open.files.size === 0);

    /* -- outwards: the recording was in the narrower circle first -- */
    const moved = await out(all, [sop, small]), pub = open.own(moved.entryId), left = inner.all();
    row('outwards: the recording keeps its id, the voice stands there once, the rest stays inside as an addition', `${pub?.id === one.entryId ? 'same id' : 'another id'}; ${tracks(open).map((x) => x.i.label).join(', ')} | ${left.map((e) => `${e.kind}: ${m.tracksIn(e).map((i) => i.label).join(', ')}`).join('; ')}`, 'Sopran · Anna, Sopran | addition: Alt · Piotr', pub?.id === one.entryId && tracks(open).length === 2 && left.length === 1 && left[0].kind === m.ADDITION_KIND && left[0].data.of === pub.id && m.tracksIn(left[0]).length === 1 && where(after.id) === 'lib-open' && clean(open) && clean(inner));
    const child = tracks(open).find((x) => x.i.label !== 'Sopran · Anna').i, all1 = JSON.stringify(open.all().map((e) => e.data));
    row('names as agreed: the first name only; a child has none, not even in the row’s own name', `${tracks(open).map((x) => `${x.i.voice}/${x.i.singer ?? '-'}`).join(', ')}`, 'Sopran/Anna, Sopran/-', !all1.includes('Testowa') && !all1.includes('Zosia') && child.voice === 'Sopran' && child.singer === undefined);
    row('the public recording holds nothing of the voice that stays inside', ['Piotr', 'Alt', line.id, inner.libraryId].some((x) => all1.includes(x)) ? 'a trace' : 'nothing', 'nothing', !['Piotr', '"Alt', line.id, inner.libraryId].some((x) => all1.includes(x)));

    /* -- what readers see -- */
    const agreed = new Set(list.filter((x) => x.library === 'lib-open').map((x) => x.file)), forged = { ...pub.data, tracks: [...pub.data.tracks, { id: 'x1', voice: 'Alt', file: { file: 'f-forged', type: 'audio' } }] };
    const visitor = m.shownToVisitors('work', forged, agreed), refusedImport = await m.mayStandThere('lib-open', true, 'work', forged, pub.data).then(() => 'went through', () => 'refused');
    row('a voice nobody asked for: an import or a hand-made entry is refused, and a visitor would not see it', `${refusedImport}; visitor sees ${visitor.tracks.length} of ${forged.tracks.length}`, 'refused; 2 of 3', refusedImport === 'refused' && visitor.tracks.length === 2);
    const both = m.rowsOf([...m.linesOf(pub, 'lib-open'), ...left.flatMap((a) => m.addedLines(a, 'lib-choir'))]);
    row('whoever reads both circles sees one song, the private voice marked', both.map((r) => `${r.name}: ${r.lines.map((l) => (l.circle === null ? 'public' : 'own circle')).join(', ')}`).join('; '), 'Sopran: public, public; Alt: own circle', both.length === 2 && both[1].lines[0].circle === 'lib-choir');

    /* -- my alto outwards and back -- */
    await agree(piotr, true, 'full');
    const stands = [where(line.id)];
    await out(all, [alt]); stands.push(where(line.id));
    const files1 = [clean(open), clean(inner), inner.all().length];
    await out(choir, [alt]); stands.push(where(line.id));
    row('a voice moves outwards and back; every time it stands once', stands.join(' → '), 'lib-choir → lib-open → lib-choir', stands.join() === 'lib-choir,lib-open,lib-choir' && files1.join() === 'true,true,0' && clean(open) && clean(inner) && tracks(open).length === 2);
    await out(choir, [sop, small]);
    row('all voices back inside: the recording comes back whole, the addition goes into it', `${open.all().length} public, ${inner.all().map((e) => `${e.kind} ${m.tracksIn(e).length}`).join()}; ${open.files.size} public files`, '0, work 3; 0', open.all().length === 0 && open.files.size === 0 && inner.all().length === 1 && inner.all()[0].kind === 'work' && inner.all()[0].id === one.entryId && tracks(inner).length === 3 && clean(inner));

    /* -- one singer out of everything public -- */
    const mixAudio = tone(440);
    await out(all, [sop, alt], { mix: { channels: [mixAudio, mixAudio], sr: SR, label: 'Whole', tracks: [sop, alt] } });
    const was = tracks(open).length, theirs = m.publicOf(studio, places, anna);
    const n = await m.withdrawSinger(studio, places, anna), still = tracks(open);
    row('one singer out of the public again: the voice and the mix it is heard in, files included', `${was} → ${still.length} (${still.map((x) => x.i.label).join()}); ${open.files.size} files; ${n} taken out`, '3 → 1 (Alt · Piotr); 2; 2', was === 3 && theirs[0]?.count === 2 && still.length === 1 && still[0].i.label === 'Alt · Piotr' && open.files.size === 2 && n === 2 && clean(open) && m.studioIndex(studio).voices.get(anna).doc.consent.yes === false);
    row('the singer cannot be published again without a new yes', await code(() => out(all, [sop])), 'noConsent', (await code(() => out(all, [sop]))) === 'noConsent');

    /* -- somebody else's public song -- */
    const other = new m.FileStore('studio-w', 'area-choir'), o = await m.createSession(other, { title: 'Moja', mode: 'free', tracks: [{ name: 'Tenor', role: 'lead' }] });
    const tk = await m.saveTake(other, { session: o.id, track: o.tracks[0], channels: [tone(150)], sr: SR, at: 0, latencyMs: 0, driftPpm: 0, device }, opts);
    await m.finishVoice(other, o.tracks[0], { songEnd: 4, codec, render: async () => { const x = await m.loadTakeAudio(other, m.studioIndex(other).takes.get(tk.id).doc, opts); return { audio: x.channels[0], sr: x.sr, at: 0 }; } });
    const was2 = JSON.stringify(open.all()), base = open.all()[0].id;
    const added = await m.publishVoices(other, choir, places, wider, { session: o.id, tracks: o.tracks, unnamed: 'Voice', codec, base: { place: all, recording: base } });
    row('my voice for a public song of others: an addition here, the public entry untouched', `${inner.own(added.entryId)?.kind} of ${inner.own(added.entryId)?.data.of === base ? 'that recording' : '?'}; ${JSON.stringify(open.all()) === was2 ? 'untouched' : 'changed'}`, 'addition; untouched', inner.own(added.entryId)?.kind === m.ADDITION_KIND && inner.own(added.entryId).data.of === base && JSON.stringify(open.all()) === was2);
    row('taken out again, nothing is left of it', `${await m.takeOut(other, o.id, places, o.tracks[0])} line; ${clean(inner) ? 'clean' : 'files left'}; ${JSON.stringify(m.studioIndex(other).sessions.get(o.id).doc.published ?? null)}`, '1 line; clean; null', clean(inner) && m.studioIndex(other).sessions.get(o.id).doc.published === undefined);

    /* -- the session's memory of it, through a file -- */
    const copy = new m.FileStore('studio-x', 'area-x'), back = await m.importSessionZip(copy, await m.sessionZip(studio, s.id)), there = m.studioIndex(copy).sessions.get(back.session).doc.published, here = session().published;
    const linesOf = (rows) => rows.map((r) => Object.values(r.lines ?? {}).sort().join('.')).join('|');
    row('a session as a file remembers its lines, and no singer’s answer', `${linesOf(there) === linesOf(here) ? 'same lines' : 'differ'}; ${[...m.studioIndex(copy).voices.values()].filter((v) => v.doc.consent !== undefined).length} answers`, 'same lines; 0 answers', linesOf(there) === linesOf(here) && ![...m.studioIndex(copy).voices.values()].some((v) => v.doc.consent !== undefined));
  } finally { globalThis.fetch = realFetch; }
  return rows;
}
