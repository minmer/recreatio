/**
 * 2026-12-25 — WHAT THE EXPORTS MAKE (documentation/CANTORIUM.md "Mix", order §7.3), every file at 48 kHz (the mix rate; takes of
 * another rate are resampled on the way into the mix worker), 24-bit for WAV and FLAC:
 *
 *   mixFile        the whole mix at a target — demo (−14 LUFS integrated, −1 dBTP) or master (no limiting) — as WAV, FLAC or MP3
 *                  320 kbps (`dsp/codec/mp3.ts`), with what it measured;
 *   stemsZip       a stereo stem per track (after its fader and pan, without the bus and the sends) in one ZIP (`phone/zipStore.ts`);
 *   takeFile       one take, dry (as it goes into the chain: corrected where its edits are rendered) or processed (through its
 *                  track's chain, after the fader, before the pan);
 *   voiceZip       every take of a voice as sung and the chosen version, aligned from the same moment, in one ZIP (`aligned.ts`);
 *   midiFile       the sung notes at their corrected centers (`midiExport.ts`);
 *   reportTracks   what the deviation report reads (`report.ts`): every take's analysis from the cache and the written notes.
 *
 * File names from the session's title (`store/studioJson.ts` `exportName`) with a word of the caller (through `t`). Browser glue.
 */

import type { LibraryStore } from '../../../library/libraryStore';
import { uniqueNames, zipStore } from '../../../phone/zipStore';
import type { MixClient } from '../../analysis/mixClient';
import type { EncodeFormat } from '../../analysis/mix.worker';
import { sessionScore, takeAudio, takeTargets } from '../../analysis/client';
import { sungOf } from '../../store/sung';
import type { TakeSamples } from '../../dsp/regie/versions';
import type { BusChain, TrackChain } from '../../dsp/mix/types';
import type { Doc } from '../../store/docs';
import type { SessionDoc, TakeDoc, TrackDoc } from '../../store/model';
import { exportName } from '../../store/studioJson';
import type { MixTrack, TrackInput } from '../mix/mixEngine';
import { MIX_RATE } from '../mix/mixAudio';
import { playedTakes } from '../../store/finished';
import { takeAnalysis, type FinalRenderer } from '../mix/mixSources';
import { alignedComp, alignedSpan, alignedTake } from './aligned';
import { sessionMidi, type MidiTrackIn } from './midiExport';
import type { ReportTrack } from './report';

export type AudioFormat = 'wav' | 'flac' | 'mp3';

const ENCODE: Readonly<Record<AudioFormat, EncodeFormat>> = { wav: 'wav24', flac: 'flac24', mp3: 'mp3-320' };
const MIME: Readonly<Record<AudioFormat, string>> = { wav: 'audio/wav', flac: 'audio/flac', mp3: 'audio/mpeg' };

/** What an export needs of the mixer. */
interface ExportMixer {
  readonly client: MixClient;
  readonly order: () => MixTrack[];
  readonly bus: BusChain;
}

interface MadeFile {
  readonly blob: Blob;
  readonly name: string;
}

const fileOf = (bytes: Uint8Array, format: AudioFormat, name: string): MadeFile =>
  ({ blob: new Blob([bytes as Uint8Array<ArrayBuffer>], { type: MIME[format] }), name: exportName(name, format) });

/** THE MIX AS A FILE at a target, with its loudness. */
export async function mixFile(mixer: ExportMixer, target: 'demo' | 'master', format: AudioFormat, name: string): Promise<MadeFile & {
  readonly lufs: number; readonly truePeakDb: number; readonly seconds: number; readonly channels: readonly Float32Array[];
}> {
  const r = await mixer.client.mix(mixer.bus, mixer.order(), { target });
  const bytes = await mixer.client.encode([r.left, r.right], r.sr, ENCODE[format]);
  return { ...fileOf(bytes, format, name), lufs: r.lufs, truePeakDb: r.truePeakDb, seconds: r.left.length / r.sr, channels: [r.left, r.right] };
}

/** A stem per track (stereo, after fader and pan, no bus), each encoded; muted tracks too (a stem is the voice, not the mix). */
export async function stems(mixer: ExportMixer, tracks: readonly Doc<TrackDoc>[], format: Exclude<AudioFormat, 'mp3'>, report?: (done: number, total: number) => void): Promise<{ readonly track: string; readonly channels: readonly Float32Array[]; readonly file: MadeFile }[]> {
  const order = new Map(mixer.order().map((m) => [m.track, m.chain]));
  const out: { track: string; channels: Float32Array[]; file: MadeFile }[] = [];
  const names = uniqueNames(tracks.map((tr, i) => exportName(`${i + 1} ${tr.doc.name}`, format)));
  for (const [i, tr] of tracks.entries()) {
    const chain = order.get(tr.id);
    if (chain === undefined) continue;
    const channels = await mixer.client.stem(tr.id, { ...chain, mute: false, solo: false }).catch(() => null);
    report?.(i + 1, tracks.length);
    if (channels === null || channels.length === 0) continue;
    const bytes = await mixer.client.encode(channels, MIX_RATE, ENCODE[format]);
    out.push({ track: tr.id, channels, file: { blob: new Blob([bytes as Uint8Array<ArrayBuffer>], { type: MIME[format] }), name: names[i]! } });
  }
  return out;
}

/** THE STEMS IN ONE ZIP. */
export async function stemsZip(mixer: ExportMixer, tracks: readonly Doc<TrackDoc>[], format: Exclude<AudioFormat, 'mp3'>, name: string, report?: (done: number, total: number) => void): Promise<MadeFile> {
  const made = await stems(mixer, tracks, format, report);
  return { blob: await zipStore(made.map((m) => m.file)), name: exportName(name, 'zip') };
}

/** ONE TAKE as a file: dry (`chain` null) or through a chain. */
export async function takeFile(mixer: ExportMixer, input: TrackInput, chain: TrackChain | null, format: Exclude<AudioFormat, 'mp3'>, name: string): Promise<MadeFile> {
  const y = await mixer.client.oneOff(input, chain === null ? null : { ...chain, mute: false, solo: false });
  return fileOf(await mixer.client.encode([y], MIX_RATE, ENCODE[format]), format, name);
}

/** ALL TAKES OF A VOICE as sung and the chosen version (as it plays, with its corrections): WAV files that begin together. */
export async function voiceZip(
  store: LibraryStore, mixer: Pick<ExportMixer, 'client'> & { readonly renderer: FinalRenderer }, track: Doc<TrackDoc>, takes: ReadonlyMap<string, Doc<TakeDoc>>,
  words: { readonly name: string; readonly take: (n: number) => string; readonly chosen: string }, report?: (done: number, total: number) => void
): Promise<MadeFile> {
  const list = track.doc.takes.flatMap((id, i) => { const t = takes.get(id); return t === undefined ? [] : [{ id, n: i + 1, doc: t.doc }]; });
  const span = alignedSpan(list.map(({ doc }) => ({ at: doc.at, seconds: doc.samples / Math.max(1, doc.sampleRate), sr: doc.sampleRate })), MIX_RATE);
  const files: MadeFile[] = [];
  const add = async (y: Float32Array, name: string): Promise<void> => { files.push(fileOf(await mixer.client.encode([y], span.sr, 'wav24'), 'wav', name)); };
  for (const [i, t] of list.entries()) {
    const a = await takeAudio(store, t.id);
    await add(alignedTake({ audio: a.audio, sr: a.sr, at: t.doc.at }, span), words.take(t.n));
    report?.(i + 1, list.length + 1);
  }
  const played = playedTakes(track.doc), held = new Map<string, TakeSamples>();
  for (const { take } of played) {
    const doc = takes.get(take)?.doc;
    if (doc === undefined || held.has(take)) continue;
    const a = (await mixer.renderer(take)) ?? await takeAudio(store, take);
    held.set(take, { audio: a.audio, sr: a.sr, at: doc.at });
  }
  if (held.size > 0) await add(alignedComp(played.map((s) => ({ take: s.take, from: s.from ?? span.from, to: s.to ?? span.to, fadeMs: s.fadeMs ?? 0 })), held, span), words.chosen);
  report?.(list.length + 1, list.length + 1);
  return { blob: await zipStore(files), name: exportName(words.name, 'zip') };
}

/** THE MIDI FILE of the session's tracks as they sound in the mix. */
export async function midiFile(store: LibraryStore, session: SessionDoc, tracks: readonly Doc<TrackDoc>[], takes: ReadonlyMap<string, Doc<TakeDoc>>, name: string): Promise<MadeFile> {
  const ins: MidiTrackIn[] = [];
  for (const tr of tracks) {
    const parts: MidiTrackIn['takes'][number][] = [];
    for (const seg of playedTakes(tr.doc)) {
      const take = takes.get(seg.take);
      if (take === undefined) continue;
      const analysis = await takeAnalysis(store, take.doc);
      if (analysis === null) continue;
      parts.push({ doc: take.doc, analysis, ...(seg.from === undefined ? {} : { from: seg.from }), ...(seg.to === undefined ? {} : { to: seg.to }) });
    }
    ins.push({ name: tr.doc.name, role: tr.doc.role, takes: parts });
  }
  const score = await sessionScore(store, session).catch(() => null);
  const bytes = sessionMidi(ins, score?.tempo ?? null, session.settings.a4);
  return { blob: new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'audio/midi' }), name: exportName(name, 'mid') };
}

/** Every take of every track with its analysis (from the cache) and the written notes, for the report. */
export async function reportTracks(store: LibraryStore, tracks: readonly Doc<TrackDoc>[], takes: ReadonlyMap<string, Doc<TakeDoc>>): Promise<ReportTrack[]> {
  const out: ReportTrack[] = [];
  for (const tr of tracks) {
    const played = new Set(playedTakes(tr.doc).map((s) => s.take));
    const list: ReportTrack['takes'][number][] = [];
    for (const [i, id] of tr.doc.takes.entries()) {
      const take = takes.get(id);
      if (take === undefined) continue;
      list.push({
        id, lane: i + 1, doc: take.doc, analysis: await takeAnalysis(store, take.doc), played: played.has(id),
        targets: await takeTargets(store, id).catch(() => []), transpose: sungOf(take.doc, tr.doc).transpose ?? 0
      });
    }
    out.push({ id: tr.id, name: tr.doc.name, role: tr.doc.role, takes: list });
  }
  return out;
}
