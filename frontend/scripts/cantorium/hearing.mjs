/**
 * 2026-12-25 — WHAT THE SINGER HEARS, CHECKED (area `hearing` of `app-cantorium-check.mjs`; documentation/CANTORIUM.md "Recording
 * engine", decision 47), in Node:
 *
 *   presets    each of the five presets is recognised after it is set, the levels stay as they were; any other mix is "custom";
 *   levels     what a take plays (a source off is left out) and what playback plays (the whole session, switches ignored);
 *   stored     a broken stored choice comes back as the default, levels clamped to −40 … 0 dB;
 *   sources    the real `headphoneSources` (ui/record/rig.ts) on the quartet score with four tracks in a studio in memory — the
 *              soprano armed and recorded once, the alto recorded: for every preset exactly the guides and takes it names, the
 *              soprano's own guide at its own level, a recorded voice heard as its take (or as its guide when the recorded tracks
 *              are off), the soprano's earlier take only when asked, playback outside a take with every voice;
 *   clock      the time label rounds to tenths before it pads (9.96 s is 0:10.0, never 0:010.0).
 */
import { build } from 'esbuild';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const AREA = 'hearing';
const SR = 24000;

/** Like `kit.bundle`, with the recorder's Vite worker URL (`?worker&url`) as an empty string: nothing here opens a microphone. */
async function bundle(kit, code) {
  const dir = await mkdtemp(join(tmpdir(), `cantorium-${AREA}-`));
  const entry = join(dir, 'entry.ts');
  await writeFile(entry, code);
  const out = join(dir, 'entry.mjs');
  await build({
    entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error', jsx: 'automatic',
    nodePaths: [join(kit.FRONTEND, 'node_modules')], loader: { '.json': 'json' },
    define: { 'import.meta.env': JSON.stringify({ DEV: false, BASE_URL: '/', VITE_APP_API: '' }) },
    plugins: [{
      name: 'worker-url',
      setup(b) {
        b.onResolve({ filter: /\?worker&url$/ }, (a) => ({ path: a.path, namespace: 'worker-url' }));
        b.onLoad({ filter: /.*/, namespace: 'worker-url' }, () => ({ contents: "export default '';", loader: 'js' }));
      }
    }]
  });
  return { mod: await import(pathToFileURL(out).href), dir };
}

export async function run(kit) {
  const A = kit.APP;
  const { mod: m, dir } = await bundle(kit, `
    export * from '${A}cantorium/ui/record/hearing';
    export { headphoneSources, playingTake } from '${A}cantorium/ui/record/rig';
    export { clockLabel, scoreSeconds } from '${A}cantorium/ui/session/sessionScore';
    export { createSession } from '${A}cantorium/store/sessions';
    export { saveTake } from '${A}cantorium/store/takes';
    export { FLAC_CODEC } from '${A}cantorium/store/audio';
    export { studioIndex } from '${A}cantorium/store/docs';
    export { planTake } from '${A}cantorium/engine/transport';
    export { parseMusicXml } from '${A}music/score/musicxml';
    export { voicesOf } from '${A}music/score/tempo';
    import { MemoryStore } from '${A}cogita/memoryBase';
    import type { MediaRef } from '${A}cogita/schema';

    /** A store without a service that keeps files in memory (as in the area "store"). */
    export class FileStore extends MemoryStore {
      files = new Map<string, Blob>();
      override async upload(file: File): Promise<MediaRef> {
        const id = crypto.randomUUID();
        this.files.set(id, new Blob([await file.arrayBuffer()], { type: file.type }));
        return { file: id, type: 'audio', name: file.name, mime: file.type, library: this.libraryId };
      }
      override async fileBlob(ref: MediaRef): Promise<Blob | null> { return this.files.get(ref.file) ?? null; }
      override async removeFiles(files: readonly MediaRef[]): Promise<void> { for (const f of files) this.files.delete(f.file); }
    }
  `);
  try {
    return await checks(kit, m);
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => undefined);
  }
}

async function checks(kit, m) {
  const rows = [];
  const R = (name, value, unit, limit, ok) => rows.push(kit.row(AREA, name, value, unit, limit, ok));
  const D = m.HEARING_DEFAULT;

  /* -- presets, levels, the stored choice ----------------------------------------------------------------------------------- */
  {
    const loud = { ...D, meDb: -3, partDb: -9, othersDb: -20, tracksDb: -11, earlierDb: -25 };
    const back = m.PRESETS.map((p) => { const h = m.withPreset(loud, p); return { p, got: m.presetOf(h), kept: h.meDb === -3 && h.partDb === -9 && h.othersDb === -20 && h.tracksDb === -11 && h.earlierDb === -25 }; });
    const bad = back.filter((x) => x.got !== x.p || !x.kept);
    R('each preset is recognised once set; the levels stay', bad.length === 0 ? `${back.length} of ${back.length}` : bad.map((x) => `${x.p}→${x.got}${x.kept ? '' : ' (levels changed)'}`).join(', '), '', `${m.PRESETS.length} of ${m.PRESETS.length}`, bad.length === 0);
    const custom = m.presetOf({ ...m.withPreset(D, 'choir'), tracks: false });
    R('a mix that is no preset reads "my own mix"', custom, '', 'custom', custom === 'custom');
    R('the default is "only the others" (the mix before the choice: no monitor, other voices, recorded tracks)', m.presetOf(D), '', 'backing', m.presetOf(D) === 'backing');
    const only = m.takeLevels(m.withPreset(loud, 'me'));
    const part = m.takeLevels(m.withPreset(loud, 'part'));
    const okOnly = only.guideDb === null && only.ownGuideDb === null && only.tracksDb === null && only.ownTakeDb === null;
    const okPart = part.ownGuideDb === -9 && part.guideDb === null && part.tracksDb === null && part.ownTakeDb === null;
    R('take levels: "only my voice" leaves every source out; "my voice + my part" only my guide at its level', okOnly && okPart ? 'yes' : JSON.stringify({ only, part }), '', 'yes', okOnly && okPart);
    const pb = m.playbackLevels(m.withPreset(loud, 'me'));
    const okPb = pb.guideDb === -20 && pb.tracksDb === -11 && pb.ownGuideDb === null && pb.ownTakeDb === null && pb.reference === false;
    R('playback outside a take: the whole session at the chosen levels, whatever is switched off', okPb ? 'yes' : JSON.stringify(pb), '', 'yes', okPb);
    const cleaned = m.cleanHearing({ me: 'yes', meDb: 12, partDb: -99, othersDb: 'x', tracks: false, earlierDb: -7.6 });
    const okClean = cleaned.me === D.me && cleaned.meDb === 0 && cleaned.partDb === -40 && cleaned.othersDb === D.othersDb && cleaned.tracks === false && cleaned.earlierDb === -8
      && JSON.stringify(m.cleanHearing('broken')) === JSON.stringify(D) && JSON.stringify(m.cleanHearing(null)) === JSON.stringify(D);
    R('a broken stored choice: defaults, levels clamped to −40 … 0 dB and whole', okClean ? 'yes' : JSON.stringify(cleaned), '', 'yes', okClean);
  }

  /* -- the real headphone sources ------------------------------------------------------------------------------------------- */
  {
    const score = m.parseMusicXml(await readFile(join(kit.FIXTURES, 'music', 'cantorium-quartet.musicxml'), 'utf8'));
    const voices = m.voicesOf(score).filter((v) => !/vp|perc/i.test(v.name)).slice(0, 4);
    const store = new m.FileStore('studio-h', 'area-h');
    const names = ['S', 'A', 'T', 'B'];
    const created = await m.createSession(store, {
      title: 'Teraz ty', mode: 'free',
      tracks: voices.map((v, i) => ({ name: names[i], role: i === 0 ? 'lead' : i === 3 ? 'bass' : 'harmony', part: { partId: v.partId, voice: v.voice } }))
    });
    const [sId, aId, tId, bId] = created.tracks;
    const device = { inputId: 'in-1', inputLabel: 'Interface', outputId: 'out-1', outputLabel: 'Headphones', channel: 0, sampleRate: SR, bufferSize: 128, latencyMs: 9.8, spreadMs: 0.1, driftPpm: 0, measuredAt: '2026-12-25T10:00:00Z' };
    const tone = new Float32Array(SR).map((_, i) => 0.1 * Math.sin((2 * Math.PI * 220 * i) / SR));
    for (const track of [sId, aId]) await m.saveTake(store, { session: created.id, track, channels: [tone], sr: SR, at: 0, latencyMs: 9.8, driftPpm: 0, device }, { codec: m.FLAC_CODEC });
    const index = m.studioIndex(store);
    const session = index.sessions.get(created.id).doc;
    const tracks = session.tracks.map((id) => index.tracks.get(id));
    const end = m.scoreSeconds(score);
    const plan = m.planTake({ from: 0, end, preRollS: 0, countInS: 2, referenceS: 1.5, tailS: 0.5 });
    const label = new Map([[sId, 'S'], [aId, 'A'], [tId, 'T'], [bId, 'B']]);
    const heard = (list) => list.filter((s) => s.kind === 'guide' || s.kind === 'track').map((s) => `${s.kind}:${label.get(s.id.split(':')[1])}`).sort().join(' ');
    const sources = (levels, armed) => m.headphoneSources({ store, session, tracks, score, timeline: score, armed, sr: SR, levels, metronome: false, from: 0, end, ...(armed === null ? {} : { plan }) });

    const want = {
      me: '',
      part: 'guide:S',
      choir: 'guide:B guide:T track:A',
      all: 'guide:B guide:S guide:T track:A',
      backing: 'guide:B guide:T track:A'
    };
    const got = {};
    for (const p of m.PRESETS) got[p] = heard(await sources(m.takeLevels(m.withPreset(D, p)), sId));
    const wrong = m.PRESETS.filter((p) => got[p] !== want[p]);
    R('a take on the soprano: every preset plays exactly what it names (alto and soprano recorded)', wrong.length === 0 ? `${m.PRESETS.length} of ${m.PRESETS.length}` : wrong.map((p) => `${p}: “${got[p]}” (want “${want[p]}”)`).join('; '), '', `${m.PRESETS.length} of ${m.PRESETS.length}`, wrong.length === 0);

    const partList = await sources(m.takeLevels(m.withPreset({ ...D, partDb: -9 }, 'part')), sId);
    const ownGuide = partList.find((s) => s.id === `guide:${sId}`);
    R('my part plays at its own level', ownGuide?.levelDb ?? 'missing', 'dB', '-9', ownGuide?.levelDb === -9);

    const noTracks = heard(await sources(m.takeLevels({ ...m.withPreset(D, 'choir'), tracks: false }), sId));
    R('recorded tracks off: the recorded alto is heard as its guide', noTracks, '', 'guide:A guide:B guide:T', noTracks === 'guide:A guide:B guide:T');

    const earlier = heard(await sources(m.takeLevels({ ...m.withPreset(D, 'part'), earlier: true }), sId));
    R('my earlier take only when asked', earlier, '', 'guide:S track:S', earlier === 'guide:S track:S');

    const reference = (await sources(m.takeLevels({ ...m.withPreset(D, 'me'), reference: true }), sId)).some((s) => s.kind === 'reference');
    const countIn = (await sources(m.takeLevels(m.withPreset(D, 'me')), sId)).some((s) => s.kind === 'countIn');
    R('the reference tone when asked; the count-in always', `${reference ? 'reference' : 'no reference'}, ${countIn ? 'count-in' : 'no count-in'}`, '', 'reference, count-in', reference && countIn);

    const playback = heard(await sources(m.playbackLevels(m.withPreset(D, 'me')), null));
    R('playback outside a take ("only my voice" chosen): every voice, recorded ones as their takes', playback, '', 'guide:B guide:T track:A track:S', playback === 'guide:B guide:T track:A track:S');
  }

  /* -- the clock label ------------------------------------------------------------------------------------------------------ */
  {
    const cases = [[9.96, '0:10.0'], [129.96, '2:10.0'], [59.96, '1:00.0'], [65.3, '1:05.3'], [0, '0:00.0'], [3.44, '0:03.4']];
    const got = cases.map(([s]) => m.clockLabel(s));
    const ok = cases.every(([, w], i) => got[i] === w);
    R('time labels round before they pad', got.join(' '), '', cases.map(([, w]) => w).join(' '), ok);
  }
  return rows;
}
