/**
 * 2026-12-25 — THE ANALYSIS WORKER (documentation/CANTORIUM.md "Analysis"; the messages in `protocol.ts`): a take's FLAC is decoded
 * here (`dsp/codec/flac.ts`), its waveform peaks drawn (`peaks.ts`), and the full analysis run (`dsp/pipeline.ts`, progress per
 * stage). The computations across the analyses of a session run here too, on the analyses this worker made or was handed (`hold`):
 * take scores per phrase and the auto-comp (`dsp/takes.ts`), ensemble intonation (`dsp/ensemble.ts`), a double aligned to its guide
 * (`dsp/doubles.ts`), the free-mode targets (`dsp/freeNotes.ts`), and what the control room asks (`dsp/takes.ts` `factsOf`,
 * `patchPart`, `recut`; `dsp/regie/tone.ts`). One job at a time, in order. No DOM.
 *
 * Kept: the samples of the last two opened takes (an analysis needs them once), the analyses of up to 24 takes (a session's).
 */

/// <reference lib="webworker" />

import { decodeFlac } from '../dsp/codec/flac';
import { decodeWav } from '../dsp/codec/wav';
import { alignDouble } from '../dsp/doubles';
import { ensembleSuggestions } from '../dsp/ensemble';
import { snapTargets } from '../dsp/freeNotes';
import { analyseTake } from '../dsp/pipeline';
import { rematchShift, toneOf } from '../dsp/regie/tone';
import { autoComp, factsOf, patchPart, phrasesFromNotes, phrasesOf, recut, scoreTake } from '../dsp/takes';
import type { TakeAnalysis } from '../dsp/types';
import { beatSecondsOf } from './inputs';
import { buildPeaks } from './peaks';
import type { AnalysisReply, AnalysisRequest } from './protocol';

const scope = self as unknown as DedicatedWorkerGlobalScope;

const SAMPLES_KEPT = 2;
const ANALYSES_KEPT = 24;
const samples = new Map<string, { readonly sr: number; readonly audio: Float32Array }>();
const analyses = new Map<string, TakeAnalysis>();

function keep<T>(map: Map<string, T>, key: string, value: T, max: number): void {
  map.delete(key);
  map.set(key, value);
  while (map.size > max) map.delete(map.keys().next().value!);
}

const post = (reply: AnalysisReply, transfer: Transferable[] = []): void => scope.postMessage(reply, transfer);

/** The buffers of an analysis's typed arrays (to transfer a copy made for the page). */
function buffersOf(a: TakeAnalysis): ArrayBuffer[] {
  const out = new Set<ArrayBuffer>();
  const f = a.features;
  for (const v of [a.f0.cents, a.f0.voiced, a.f0.conf, f.rmsDb, f.peakDb, f.flatness, f.zcr, f.hf, f.sibDb, f.lowDb, f.flux, f.onset, f.cls]) {
    if (v.buffer instanceof ArrayBuffer) out.add(v.buffer);
  }
  return [...out];
}

const need = (keys: readonly string[]): string[] => keys.filter((k) => !analyses.has(k));

function handle(req: AnalysisRequest): void {
  const { id } = req;
  switch (req.op) {
    case 'open': {
      /* Takes are FLAC; a WAV (a stand-in codec, an imported file) is read as well. */
      const b = req.bytes;
      const decoded = b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 ? decodeWav(b) : decodeFlac(b);
      const audio = decoded.channels[0];
      if (audio === undefined || (req.samples > 0 && audio.length !== req.samples)) { post({ id, error: 'audioMismatch', done: true }); return; }
      keep(samples, req.key, { sr: decoded.sr, audio }, SAMPLES_KEPT);
      const peaks = buildPeaks(audio, decoded.sr);
      const copy = audio.slice();
      const peakBuffers = peaks.levels.flatMap((l) => [l.min.buffer as ArrayBuffer, l.max.buffer as ArrayBuffer]);
      post({ id, opened: { sr: decoded.sr, audio: copy, peaks }, done: true }, [copy.buffer, ...peakBuffers]);
      return;
    }
    case 'analyse': {
      const s = samples.get(req.key);
      if (s === undefined) { post({ id, notOpen: true, done: true }); return; }
      const p = req.params;
      const beatSeconds = beatSecondsOf(p.beats);
      const analysis = analyseTake(s.audio, s.sr, {
        role: p.role, a4: p.a4, targets: p.targets, offset: p.offset,
        ...(p.thresholds === undefined ? {} : { thresholds: p.thresholds }),
        ...(p.profile === undefined ? {} : { profile: p.profile }),
        ...(beatSeconds === undefined ? {} : { beatSeconds }),
        ...(req.extra === undefined || req.extra.length === 0 ? {} : { extraTracks: req.extra }),
        ...(req.lyrics === undefined || req.lyrics.length === 0 ? {} : { lyricVowels: req.lyrics }),
        progress: (stage, fraction) => post({ id, stage, fraction })
      });
      keep(analyses, req.key, analysis, ANALYSES_KEPT);
      samples.delete(req.key);
      const out = structuredClone(analysis);
      post({ id, analysis: out, done: true }, buffersOf(out));
      return;
    }
    case 'hold':
      keep(analyses, req.key, req.analysis, ANALYSES_KEPT);
      post({ id, done: true });
      return;
    case 'drop':
      for (const k of req.keys) { analyses.delete(k); samples.delete(k); }
      post({ id, done: true });
      return;
    case 'freeTargets': {
      const a = analyses.get(req.key);
      if (a === undefined) { post({ id, missing: [req.key], done: true }); return; }
      post({ id, targets: snapTargets(a.align.notes, a.shapes, a.key, a.f0), done: true });
      return;
    }
    case 'scores': {
      const missing = need(req.takes.map((t) => t.key));
      if (missing.length > 0) { post({ id, missing, done: true }); return; }
      const first = req.takes[0];
      const phrases = req.targets.length > 0 ? phrasesOf(req.targets)
        : first === undefined ? [] : phrasesFromNotes(analyses.get(first.key)!, first.at);
      const takes = req.takes.map((t) => scoreTake(analyses.get(t.key)!, req.targets, {
        at: t.at, phrases, ...(req.thresholds === undefined ? {} : { thresholds: req.thresholds })
      }));
      post({ id, scores: { phrases, takes }, done: true });
      return;
    }
    case 'comp': {
      const missing = need(req.takes.map((t) => t.key));
      if (missing.length > 0) { post({ id, missing, done: true }); return; }
      const comp = autoComp(req.takes.map((t) => ({ id: t.id, analysis: analyses.get(t.key)!, at: t.at })), req.phrases,
        req.thresholds === undefined ? {} : { thresholds: req.thresholds });
      post({ id, comp, done: true });
      return;
    }
    case 'regie': {
      const missing = need(req.takes.map((t) => t.key));
      if (missing.length > 0) { post({ id, missing, done: true }); return; }
      const takes = req.takes.map((t) => ({ id: t.key, analysis: analyses.get(t.key)!, at: t.at })), first = takes[0];
      const phrases = req.targets.length > 0 ? phrasesOf(req.targets) : first === undefined ? [] : phrasesFromNotes(first.analysis, first.at);
      post({ id, facts: factsOf(takes, phrases, req.options), done: true });
      return;
    }
    case 'patch':
    case 'recut': {
      const missing = need(req.takes.map((t) => t.key));
      if (missing.length > 0) { post({ id, missing, done: true }); return; }
      const takes = req.takes.map((t) => ({ id: t.key, analysis: analyses.get(t.key)!, at: t.at }));
      post({ id, patch: req.op === 'patch' ? patchPart(takes, req.segments, req.donor, req.from, req.to, req.lo, req.hi) : recut(takes, req.segments, req.at, req.lo, req.hi), done: true });
      return;
    }
    case 'rematch':
    case 'tone': {
      const a = analyses.get(req.take.key);
      if (a === undefined) { post({ id, missing: [req.take.key], done: true }); return; }
      if (req.op === 'rematch') post({ id, shift: rematchShift(a, req.targets, req.take.at), done: true });
      else post({ id, tone: toneOf(a, req.from - req.take.at, req.to - req.take.at), done: true });
      return;
    }
    case 'ensemble': {
      const missing = need(req.voices.map((v) => v.key));
      if (missing.length > 0) { post({ id, missing, done: true }); return; }
      const got = ensembleSuggestions(req.voices.map((v) => ({ track: v.track, role: v.role, offset: v.at, analysis: analyses.get(v.key)! })), req.options);
      post({ id, ensemble: [...got.entries()], done: true });
      return;
    }
    case 'double': {
      const missing = need([req.guide.key, req.double.key]);
      if (missing.length > 0) { post({ id, missing, done: true }); return; }
      const double = alignDouble({ analysis: analyses.get(req.guide.key)!, at: req.guide.at }, { analysis: analyses.get(req.double.key)!, at: req.double.at }, req.options);
      post({ id, double, done: true });
      return;
    }
  }
}

/* One job at a time, in the order they came (every job is synchronous). */
scope.onmessage = (e: MessageEvent<AnalysisRequest>) => {
  const req = e.data;
  try {
    handle(req);
  } catch (err) {
    post({ id: req.id, error: err instanceof Error ? err.message : String(err), done: true });
  }
};
