# Cantorium — the recording studio

Status: built 2026-12-25 (migration `0160_cantorium.sql`; report in [CANTORIUM-REPORT.md](CANTORIUM-REPORT.md)). The fourth
part beside the **Library** (sources, [LIBRARY.md](LIBRARY.md)), the **Scriptorium** (writing, [SCRIPTORIUM.md](SCRIPTORIUM.md))
and **Cogita** (knowledge, [COGITA.md](COGITA.md)): the Cantorium records, analyses, corrects (pitch, timing, level) and mixes
sung voices — in the browser, sealed, non-destructively. First use: a cappella numbers in which one singer records every voice
(lead, harmonies, bass, vocal percussion) and wants them in tune and tight **without sounding artificial**.

The shared score core it reads music with is described in [MUSIC.md](MUSIC.md).

## Principles (section 0 of the order)

- **Non-destructive, always.** A raw take is never changed. Every correction is an edit list per note, region and track
  (`EditList`, `cantorium/dsp/types.ts`); what is heard is rendered from the take plus the list. Renders are a cache.
  Bypass gives the original back exactly (the null test checks it bit for bit).
- **The score is the reference.** A session with a score aligns every take to its voice; without a score (free mode, like
  Tony) notes are found in the singing and snapped to the detected key's scale.
- **Suggest, never force.** Every correction is offered with its reason in plain words, its size and a confidence, and is
  accepted or rejected per note, phrase, track or all at once. Thresholds are conservative (below).
- **Natural first.** Vibrato, scoops, falls, overshoot and preparation stay; a pitch correction shifts the note's center and
  ramps in after the onset, it never flattens the curve. Breaths are lowered, never removed; consonants are never
  pitch-processed. Hard "robot" tuning exists only as an effect chosen on purpose (`track.hard`).
- **Fast where it matters.** Light pitch analysis runs while recording (karaoke line); the full analysis runs in a worker
  after the take; an edit is heard at once through the fast renderer (tier A), the better renderer works in the background.
- **Closed headphones.** After every take the bleed check compares the take with what was played; a leak is shown and can be
  removed (NLMS) — as a choice, not silently.

## Where it lives

- Menu: "Meine Arbeit" block after the Scriptorium (`app.view.cantorium`, icon `mic`); route `#/workspace/cantorium` →
  `cantorium/<studio>/<session>/<mode>` with the modes `nagrywanie` (record), `edycja` (edit) and `miks` (mix); further
  `cantorium/<studio>/urzadzenia` (devices and calibration) and `cantorium/<studio>/licencje` (about / licences).
- Code: `frontend/src/app/cantorium/` — `dsp/` (pure signal processing: pitch, features, alignment, decomposition,
  suggestions, rendering, mix, codecs; runs in workers and in Node), `engine/` (browser audio: capture worklet, writer worker,
  OPFS chunks, transport, headphone mix, meters, calibration), `models/` (model registry, ONNX Runtime Web in a worker,
  neural pitch trackers, tier C), `store/` (sealed documents and files), `analysis/` (the analysis and render workers),
  `ui/` (screens; the lazy bundle starts at `ui/CantoriumView.tsx`). `frontend/src/app/music/score/` is shared.
- Words: `frontend/src/locales/<lang>/cantorium*.json` (`cantorium`, `cantoriumWords`, `cantoriumEngine`,
  `cantoriumModels`, and the files of the screens).

## Data model

A **studio** is a collection of kind `studio` in the shared sealed store (`app.library` / `app.library_entry` /
`app.library_file`), **one per area** (filtered unique index `ux_library_studio_area`; the service answers 409 "Ten obszar ma
już swoje Cantorium"). Who reads the area reads its studio; studios are never public (`PublicLibraryAsync` leaves them out).
Moving entries works only studio → studio (`Library.MayMove`). Studio rows never appear in the lists of the other parts
(`library.ts` `studioRows()`; `loadLibraries` filters them out like notes).

| entry kind | what | holds |
|---|---|---|
| `session` | one piece (or free singing) | title, work and number (for grouping: "Musical Dębniki", "Nr 1"), mode `score`/`free`, the score source, settings (A4, pure intervals, stacked thresholds, count-in, pre-roll, click), track order, room tone, where it was published |
| `track` | one voice: a score voice or an extra (double, VP, harmony not in the score) | role (lead, harmony, bass, vp, double, extra), score voice, voice profile, guide (for doubles: track/take, tightness, endings, consonants), take lanes, comp, tier, hard tuning |
| `take` | one recording | the raw FLAC (sealed file), sample rate, length, bit depth, session time of the first sample, latency and drift taken off, device profile, peak/clipped, the analysis cache (sealed file + algorithm version), **the edit list**, accepted/rejected suggestions, bleed result, finished renders (sealed files, a cache) |
| `mix` | the session's mix | one chain per track, the bus |
| `voice` | a singer's voice profile | range, vibrato statistics, tendencies, preferred macro strengths |

Types: `cantorium/store/model.ts`. Files: takes as FLAC 24-bit (`audio/flac`, sealed in pieces up to 500 MB), analysis caches
and renders as sealed files. What the service sees: ciphertext, sizes, times. Nothing else — no audio, no score, no names,
no lyrics, no analysis.

**Score sources.** A MusicXML (or `.mxl`) imported into the session is stored sealed in the studio. A score attached to a
Library `score` work (also reached from a Scriptorium text whose material it is) is copied into the studio as well, and the
session keeps the link (library, entry, file, version) and the SHA-256 of the bytes it recorded against.

**Links.** The Cantorium points at the Library and the Scriptorium; they never point back. The score work's page shows
"recordings in the Cantorium" computed from the studios the reader can open (`store/refs.ts`; nothing is stored on the
Library side). A finished mix is **published to the Library** as a `recording` with voice tracks (the mix as `whole`, the
stems as `part` per voice); Cogita can then use the recording like any other.

**JSON / ZIP.** A session exports as JSON (`recreatio.cantorium.session`, documents with stable local names) or as ZIP
(the JSON plus the FLAC files and the score); importing makes new ids and uploads the files again (`store/studioJson.ts`).

**MCP.** Read-only and compact: the AI snapshot of a studio holds one short text per session — tracks, takes, deviation
statistics, open suggestions — never audio (`aiAccess/aiSnapshot.ts`, part `studio`).

## Recording (engine)

- `getUserMedia` with echo cancellation, noise suppression and auto gain **off**, the chosen device and channel, the
  device's native sample rate; one `AudioContext` at that rate.
- The capture **AudioWorklet** sends float32 frames to the **writer worker** — through a SharedArrayBuffer ring when the page
  is cross-origin isolated, otherwise through a MessagePort transferred from the worklet straight to the worker (the normal
  path: the app is not isolated, because it is served from GitHub Pages and loads cross-origin resources). The worker writes
  1 s chunks to OPFS while recording, with a journal: a crash or a closed tab loses at most the last second; on the next
  start `engine/recovery.ts` rebuilds the take. Chunks are plaintext on this device only while recording and are deleted when
  the take is saved sealed.
- After recording: FLAC 24-bit, sealed, uploaded in pieces.
- **Latency calibration**: an MLS (or sweep) is played and recorded five times; the median is the latency, the spread is
  shown; a 60 s test measures clock drift between output and input (ppm) and takes are resampled to undo it. The device
  profile is kept on the device and in each take.
- Transport: count-in, pre-roll, punch in/out, cycle recording into take lanes, auto-stop, 3 s of room tone before the first
  take (noise floor warning), meters (peak, RMS, true peak), gain advice (peaks around −12 dBFS).
- Headphone mix: the score's guide synth per voice, recorded tracks, click, a reference pitch before the take.
- While recording: a light live pitch line over the target notes (karaoke); display frames are dropped when the machine is
  busy, audio never.

## Analysis

All in a worker, in pure TypeScript (WASM-free baseline), at a 5 ms hop, pitch in cents on the MIDI scale (6900 = A4 at the
session's A4):

1. pitch: pYIN (`dsp/pyin.ts`), optionally fused with neural trackers (`models/`), with octave repair by a Viterbi over the
   candidates and a score-informed prior on the second pass (`dsp/f0.ts`); unvoiced stays unvoiced;
2. frame features: levels, flatness, zero crossings, sibilance and low bands, SuperFlux onsets, and the class of every frame
   (silence, voiced, unvoiced consonant, breath — lyrics option B) (`dsp/features.ts`);
3. alignment to the score voice (`dsp/align.ts`), or free notes and key (`dsp/freeNotes.ts`); the **vowel onset is the musical
   onset**, the consonant before it is the pre-onset;
4. decomposition of every note (`dsp/decompose.ts`): center (mean over whole vibrato cycles), slow drift (< 3 Hz), vibrato
   (rate, extent, regularity, onset), fine jitter, transitions in and out (scoop, glide, overshoot, preparation, fall);
5. measures per note (`dsp/measure.ts`) and suggestions (`dsp/suggest.ts`).

The result (`TakeAnalysis`) is cached sealed with its algorithm version; a newer version recomputes it.

## Suggestions

| | leave | mild | clear |
|---|---|---|---|
| pitch, solo | < 8 ct | 8–20 ct | > 20 ct |
| pitch, stacked voices | < 5 ct | 5–12 ct | > 12 ct |
| timing, solo | < 10 ms | 10–30 ms | > 30 ms |
| timing, stacked | < 7 ms | 7–20 ms | > 20 ms |

Each suggestion carries its reason (`cantoriumWords.reason.*`, e.g. „+18 ct za nisko; trzymany dźwięk opada o 25 ct na
końcu”). Macros apply a strength 0–100 % to pitch center, drift, timing and leveling, with a retune speed; notes changed by
hand stay. Ensemble intonation compares held chords between stacked voices (equal temperament; pure intervals as an option,
off by default). Takes are scored per phrase; auto-comp picks the best phrase of each take and cuts in silences or at
consonants; manual comp drags segments. Doubles are aligned to their guide like VocAlign (DTW, tightness, endings,
consonants) and the warp is part of the edit list.

## Editor

Piano roll with the target notes as ghosts (with their syllables), the sung notes as blobs with the pitch curve coloured by
deviation, waveform, take lanes and a suggestion lane; several tracks; tools for selection, center, drift, vibrato,
transition, timing, split/merge, level; immediate preview, loop, scrub, solo/mute, A/B (original vs corrected), unlimited
undo/redo saved with the take, keyboard shortcuts; canvas drawing.

## Rendering tiers

| tier | how | used for |
|---|---|---|
| A | TD-PSOLA in TypeScript (`dsp/render/psola.ts`) | instant preview; small shifts; time edits |
| B | a WORLD-style vocoder in TypeScript (CheapTrick, D4C, synthesis; `dsp/render/world/`) | final render of larger shifts, formant changes, notes that fail tier A's gates |
| C | PC-NSF-HiFiGAN through ONNX Runtime Web (WebGPU, else WASM), 44.1 kHz with resampling (`models/nsfHifigan.ts`) | optional, non-commercial weights; off with the NC switch |

Only edited notes are rendered and spliced into the original with short crossfades in unvoiced or quiet frames; unvoiced
frames are never pitch-processed; the tier can be chosen per note; quality gates (splice, level, phasiness, formant) send a
failing note to the next tier. Permissive alternatives to tier C, not shipped: pc-ddsp (CombSub; train outside the app) and
BigVGAN v2.

## Mix

Per track: high-pass by role, de-click/plosive, denoise (spectral gating from the room tone, at most 10–12 dB), breaths
lowered (−6 … −12 dB), de-esser 5–9 kHz, leveling ±6 dB, EQ presets, two compressor stages, saturation, reverb and delay sends.
Bus: reverb (procedurally generated impulse responses — no third-party IRs), delay, glue compressor, true-peak limiter.
Loudness after ITU-R BS.1770-4 / EBU R128. Exports: **demo** −14 LUFS / −1 dBTP, **master** −1 dBTP without loudness
normalisation. Vocal percussion: hit classification (kick, snare, hat), grid timing as time edits, transient shaper, kick
enhancement. Bass: a sub-octave layer that follows the bass line.

Exports: takes dry or processed as WAV or FLAC (24-bit / 48 kHz), stems, the mix as WAV and MP3, corrected notes as MIDI, the
deviation report as CSV and as a printable page (PDF through the browser's print).

## Models and licences

Code in the Cantorium's bundles is permissive only (MIT, BSD, Apache-2.0, ISC, zlib); no GPL, AGPL or LGPL — Rubber Band is
not used. Model weights may be non-commercial; every model is in the registry (`cantorium/models/registry.ts`) with licence,
size, source, `nonCommercial` and its fallback, and shown in "O programie / licencje". One switch turns every non-commercial
model off; the permissive fallbacks (pYIN, tiers A/B, spectral gating, the vowel/consonant classifier) keep everything
working. Models load only from the app's own origin (`cantorium/models/`), lazily, are verified by SHA-256 and kept in Cache
Storage; the first download shows its size and progress; "install from file" covers a site without them.
`node frontend/scripts/cantorium-models.mjs` fetches them into the git-ignored `frontend/public/cantorium/models/`.
`frontend/scripts/cantorium/models.mjs` fails when a GPL/AGPL/LGPL artefact is bundled or a model is missing from the registry.

## Browsers and devices

Desktop Chrome and Edge first (AudioWorklet, WebGPU, OPFS). Firefox and Safari run the WASM/JS paths; `engine/caps.ts` says
what is missing and the devices page shows it. Phones (and the Android app): play, comment and a rough take; no
calibration wizard, no tier C.

## Checks and benchmarks

- `cd frontend && node scripts/app-cantorium-check.mjs [area …]` — areas `score`, `pitch`, `align`, `suggest`, `render`,
  `world`, `codec`, `mix`, `engine`, `models`, `store`, `browser`, `perf`; part of `npm run app:check`. Rows marked as
  measurements are written to `scripts/cantorium/last-results.json` on a full run.
- Own recordings: put WAV files with a MusicXML of the same name into `frontend/scripts/fixtures/cantorium/own/` and run
  `node scripts/cantorium-bench.mjs` (pitch tracker comparison, alignment and suggestion statistics per file).

## Decisions taken without the owner

(Collected during the build; the report lists them with reasons.)

1. Collection kind `studio`, one per area, never public; studio rows hidden from the other parts' lists.
2. Migration number 0160; the kind is added to whatever the constraint allows; the down step lives in `Sql/down/` and is
   never run by the service.
3. No app-wide cross-origin isolation (it would break cross-origin resources of the site); SAB only when isolated, the
   MessagePort path otherwise.
4. Raw recording chunks in OPFS are plaintext on the device during recording only; deleted once the take is saved sealed.
5. Takes stored as FLAC 24-bit; renders kept as a small sealed cache per take (at most three).
6. Reverb impulse responses generated procedurally (no licence question).
7. MP3 written by an own Layer III encoder (LAME, shine and lamejs are LGPL); PDF of the deviation report through the
   browser's print view.
8. onnxruntime-web 1.31.1 (MIT) as the only new dependency; model files and its WASM files are not in git and not in the
   published build unless the owner decides so.
9. The AI (MCP) view of a studio is a text summary per session; never audio.
