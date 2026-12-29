# Cantorium — the recording studio

Status: built 2026-12-25 (migration `0160_cantorium.sql`; report in [CANTORIUM-REPORT.md](archive/CANTORIUM-REPORT.md)). The fourth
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
  `cantorium/<studio>/<session>/<mode>` with the modes `nagrywanie` (record), `rezyserka` (control room), `edycja` (edit) and `miks` (mix); further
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
| `session` | one piece (or free singing) | title, work and number (for grouping: "Musical Dębniki", "Nr 1"), mode `score`/`free`, the score source and earlier versions some takes still need (`earlier`), settings (A4, pure intervals, stacked thresholds, count-in, pre-roll, click), track order, room tone, borders of places corrected by hand (`borders`), the common length of the finished voices (`span`), which track is which line in a Library (`published`) |
| `track` | one **row**: one written voice (or an extra: double, VP, harmony not in the score), one singer, one octave | role (lead, harmony, bass, vp, double, extra), score voice, singer (`voice`), `transpose` in semitones, the finished voice (`finished`), guide (for doubles: track/take, tightness, endings, consonants), take lanes, comp, tier, hard tuning |
| `take` | one recording | the raw FLAC (sealed file), sample rate, length, bit depth, session time of the first sample, latency and drift taken off, device profile, what it was sung as (`sung`: voice, singer, octave), the score version it was sung with (`score`, when it is not the session's), peak/clipped, the analysis cache (sealed file + algorithm version), **the edit list**, accepted/rejected suggestions, bleed result, finished renders (sealed files, a cache) |
| `mix` | the session's mix | one chain per track, the bus, the finished voices of the base it points at (`voices`) |
| `voice` | a singer's voice profile | name, child or not, the answer about public areas (`consent`), range, vibrato statistics, tendencies, preferred macro strengths, what the singer's answers taught (comparisons, reaction times) |
| `review` | the control room of one track | marks, answers, locks, the retake list, the pace, a summary for the assistant, the steps Undo takes back |

Types: `cantorium/store/model.ts`. Files: takes as FLAC 24-bit (`audio/flac`, sealed in pieces up to 500 MB), analysis caches
and renders as sealed files. What the service sees: ciphertext, sizes, times. Nothing else — no audio, no score, no names,
no lyrics, no analysis.

**Score sources.** A MusicXML (or `.mxl`) brought as a file is stored sealed in the studio and belongs to the session. Sheet music of a
Library `score` work (also reached from a Scriptorium text whose material it is) is used **where it stands** when everybody in the
studio can read it, else copied; the session keeps the link (library, entry, file, version) and the SHA-256 of the bytes it
recorded against ("A song of a wider circle").

**Links.** The Cantorium points at the Library and the Scriptorium; they never point back. The score work's page shows
"recordings in the Cantorium" computed from the studios the reader can open (`store/refs.ts`; nothing is stored on the
Library side). Finished voices are **published to the Library** as lines of one `recording` ("Publishing"); Cogita can then use the
recording like any other.

**JSON / ZIP.** A session exports as JSON (`recreatio.cantorium.session`, documents with stable local names) or as ZIP
(the JSON plus the FLAC files and the score, also one that stands in a wider circle; a singer's answer about public areas never
travels); importing makes new ids and uploads the files again (`store/studioJson.ts`).

**MCP.** A studio can be part of an AI link (Account → AI access). Its snapshot carries the brief `studio`
(`cantorium/links/aiBrief.ts`, built by `aiStudio.ts`, loaded only when a link holds a studio): per session the score and the
tracks, and per note bar, beat, syllable, written pitch, the deviation in ct and ms, what was corrected and by how much, the
decisions and the open suggestions; and from the control room (`links/aiRegie.ts`) the state per phrase, the open questions, the
marks with their chips, the places to sing again with reasons, and what was decided. The assistant reads it with `get_cantorium_sessions` (`backend/Api/Library/AiMcp.Studio.cs`,
[MCP.md](MCP.md) "Cantorium"). Never audio, file ids or singers' names.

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
- **Where a take sits** (`engine/transport.ts`): the recording starts on a sample of the context clock (the worklet's
  `currentFrame`), the mix on the same clock; a take's first sample sits at `sessionAt(plan, start − t0 − latency)`. The
  latency is the calibration's; without one, a latency learned from a take moved onto its notes (decision 48, kept per pair of
  devices, "Forget" in the input bar); else the browser's estimate (`baseLatency + outputLatency + MediaTrackSettings.latency`),
  which is short in Firefox (no input latency) and with a chosen output in Firefox (an `<audio>` element adds its buffer). The
  playheads (recording, playing back, practice, the editor) show the time being **heard**: the scheduled time less the output
  latency the browser reports. Practice uses the same latency as a take.
- Transport: count-in, pre-roll, punch in/out, cycle recording into take lanes, auto-stop, 3 s of room tone before the first
  take (noise floor warning), meters (peak, RMS, true peak), gain advice (peaks around −12 dBFS).
- Headphone mix: the score's guide synth per voice, recorded tracks, click, a reference pitch before the take.
- **What I hear while singing** is the singer's own choice, always in view above the tracks ("In my headphones while I sing",
  `ui/record/HeadphonePanel.tsx`, model in `ui/record/hearing.ts`): five presets — only my voice · my voice + my part (the
  guide of the voice I sing) · my voice + the others · everything · only the others — and the sources one by one as on/off
  buttons: my voice live (the soft monitor), my part, the other voices, the recorded tracks, my earlier take (the armed track's
  playing take), the click (the session's metronome, the same flag as the transport bar's) and the reference tone; a slider per
  source under "Levels". Kept per device. The count-in always sounds. Practice has the same "my voice" switch.
- **Take lanes line up**: the lanes of all tracks share one set of columns (play · number · bar · place and length · marks ·
  menu, CSS subgrid); the marks (bleed, analysis, plays) sit in one column, so the bars of every track stand on the same time
  line.
- While recording: a light live pitch line over the target notes (karaoke); display frames are dropped when the machine is
  busy, audio never.

### Rows: one written voice, one singer, one octave (2026-12-27)

- A track is a **row**. Two singers of the soprano are two rows under one heading, and so is one singer once as written and once an octave
  lower ("Another singer for this voice"). Singer and octave are chosen on the row before singing.
- **Every take carries the three itself** (`TakeDoc.sung`, `store/sung.ts`). Changing the row later leaves its takes as they were sung, and the
  lane says so. Takes are compared, chosen and joined only within one row, and only those sung as the row says.
- A take that lies an octave away from the choice gets one sentence ("This take lies an octave lower than chosen") and one button that
  corrects take and row (`Alignment.octave`).
- In the headphones another singer of the voice being sung is silent; the guide sounds in the octave of the row.
- Mix, exports, report, Library and the AI summary name rows by voice, singer and octave (`ui/rowNames.ts`); the AI summary says "singer 1, 2 …".
- Room is left for a voice computed an octave away (a row is data); nothing of it is built.

### Keep or discard (2026-12-27)

After every recording one question: **Keep** (Enter), **Discard** (Delete) or discard and sing again (R), Space to hear it; big buttons on a phone. Of
several recordings (a cycle, the rounds of a place) each is decided by itself, the best one first. Until then the recording lies on this device only (`engine/decisions.ts`, `ui/record/undecided.ts`), can be heard and is judged,
and nothing goes to the account (`store/drafts.ts`). Keep puts it in place; that can be undone. Discard can be taken back for ten minutes, then the
sound is overwritten and deleted. Nothing decides by itself: after a closed tab or a crash the question comes back, in the
recording screen, the control room and on the studio's first page. Without a network "keep" is remembered and carried out later.

## Analysis

All in a worker, in pure TypeScript (WASM-free baseline), at a 5 ms hop, pitch in cents on the MIDI scale (6900 = A4 at the
session's A4):

1. pitch: pYIN (`dsp/pyin.ts`), optionally fused with neural trackers (`models/`), with octave repair by a Viterbi over the
   candidates and a score-informed prior on the second pass (`dsp/f0.ts`); unvoiced stays unvoiced;
2. frame features: levels, flatness, zero crossings, sibilance and low bands, SuperFlux onsets, and the class of every frame
   (silence, voiced, unvoiced consonant, breath — lyrics option B) (`dsp/features.ts`);
3. alignment to the score voice (`dsp/align.ts`), or free notes and key (`dsp/freeNotes.ts`); the **vowel onset is the musical
   onset**, the consonant before it is the pre-onset;
   lyrics option A, when the MMS aligner is installed and non-commercial models are allowed, gives each syllable's vowel
   onset; option B (the frame classes) is the fallback and the cross-check (`dsp/align/lyricCheck.ts`): within 40 ms they agree
   and B's finer onset stays; when B stands on no clear onset and there is one within 30 ms of A's vowel, the note moves there;
   otherwise the note is marked for review and its suggestions become unsure;
4. decomposition of every note (`dsp/decompose.ts`): center (the mean of the slow part, vibrato filtered out, over the stable
   part and before a sag at the end), slow drift (< 3 Hz, a 4th-order zero-phase low-pass of the curve with its vibrato fitted
   out by weighted least squares, `dsp/trendFit.ts` — a slow sag at the end is drift), vibrato (rate, extent, regularity,
   onset), fine jitter (> 10 Hz, left alone), transitions in (scoop, glide, overshoot until the curve reaches the note) and out
   (only what is steep on the trend, ≥ 400 ct/s within the last 200 ms: release, fall, glide or preparation into the next note);
5. measures per note (`dsp/measure.ts`), **where the take sits as a whole** (`dsp/placement.ts`, decision 48: the median vowel
   onset of the scored notes against the written ones, sure from 6 notes, 20 ms, 2/3 of the notes on that side and three
   standard errors) and suggestions (`dsp/suggest.ts`).

The result (`TakeAnalysis`) is cached sealed with its algorithm version (2 since the placement) and the take's position
(`offset`); a newer version or a moved take recomputes it.

## Suggestions

| | leave | mild | clear |
|---|---|---|---|
| pitch, solo | < 8 ct | 8–20 ct | > 20 ct |
| pitch, stacked voices | < 5 ct | 5–12 ct | > 12 ct |
| timing, solo | < 10 ms | 10–30 ms | > 30 ms |
| timing, stacked | < 7 ms | 7–20 ms | > 20 ms |

Each suggestion carries its reason (`cantoriumWords.reason.*`, e.g. „+18 ct za nisko; trzymany dźwięk opada o 25 ct na
końcu”). Timing is judged against where the take sits as a whole: when the whole take is late or early (a sure placement), each
note's onset and end count from that offset — in the suggestions, the timing macro, the take scores and the voice profile — and
the editor offers one move of the take instead. Macros apply a strength 0–100 % to pitch center, drift, timing and leveling, with a retune speed; notes changed by
hand stay. Ensemble intonation compares held chords between stacked voices (equal temperament; pure intervals as an option,
off by default). Takes are scored per phrase; auto-comp picks the best phrase of each take and cuts in silences or at
consonants; manual comp drags segments. Doubles are aligned to their guide like VocAlign (DTW, tightness, endings,
consonants) and the warp is part of the edit list.

## Editor

Piano roll with the target notes as ghosts (with their syllables), the sung notes as blobs with the pitch curve coloured by
deviation, waveform, take lanes and a suggestion lane; several tracks; tools for selection, center, drift, vibrato,
transition, timing, split/merge, level; immediate preview, loop, scrub, solo/mute, A/B (original vs corrected), unlimited
undo/redo saved with the take, keyboard shortcuts; canvas drawing.

As built (`ui/edit/`, workers in `analysis/`): `EditMode.tsx` puts the roll (`RollCanvas.tsx`, `paint.ts`, `tiles.ts`) beside
side panels (suggestions, macros, takes and comping, doubles, the note inspector, rendering, shortcuts). The selected track is
drawn in front in its voice colour (`ui/voices.ts`, the same colour as its track row); the other tracks are dimmed and cached
in 512² tiles. When the browser's GPU is a software one (SwiftShader and the like), the roll and its tiles draw on CPU canvases
— measured: 117 ms per frame on the emulated GPU against 17 ms on CPU canvases. A preview renders only the changed notes and is
patched into the corrected copy in place (`analysis/renderClient.ts`, two lanes in `render.worker.ts`: preview and final); the
final render runs after 4 s of quiet, tier B by default, tier C only when allowed, installed and chosen. A/B switches gains with
the original at exactly 1 (matched loudness on by default); a preview that arrives while playing is swapped in with a 12 ms
crossfade on the same timeline. Undo is the take's saved history (`store/history.ts`, written 1.5 s after the last change).
Snap goes to the target note within 30 ct, otherwise to the semitone; Alt drags freely. The canvas carries `data-view`,
`data-draw-ms` and `data-frames` for the checks.

A take that sits off its written notes as a whole gets a note below the roll and a line above it that leads there (`ui/edit/PlacementNote.tsx`; below, because it comes with the analysis and must not push the panel's tabs away): by how much, on
how many notes and how far they scatter, why it may be (uncalibrated: the assumed latency; calibrated: sung so, or a stale
calibration), the devices page, and "Move the take N ms earlier/later" (`TakeDoc.at`; undo in the message). The take is
analysed again where it then sits and the render workers load it anew; edits stay (note ids `t<index>`, take-local times).
An uncalibrated take also teaches the corrected latency to new takes on its devices (a switch, on by default).

What goes on is always said (decision 49):

- **"You hear"** beside Play (`HearingLine.tsx`, the cases in `hearing.ts`): the take under the playhead and whether it is the
  original (A is on / nothing is corrected / the corrected version is still computed / it failed), the quick version (tier A)
  or the final quality (tiers B/C); the takes a comp is made of; the state of the other voices.
- **Overview** (`FlowPanel.tsx`, the first panel): four steps with their real state — the takes measured (stage, per cent, time
  running, the neural model at work, or the place in the queue: `analysisQueue` of `analysis/client.ts`), the best take per
  phrase chosen, the corrections in what is heard, the sound computed and saved. "Accept N clear corrections" takes the clear,
  surely measured suggestions of every take the voice plays, only where it plays (other takes through `reviewOther.ts`, with
  their undo history); one Undo takes all of it back. Chord tuning and unsure suggestions are never in a batch.
- **Takes**: under every phrase why this take plays it (`compWhy.ts`: best, almost level, patched, kept to save a cut, by hand)
  and the phrase to hear in every take alone.
- **Changes** (`ChangesPanel.tsx`, `changes.ts`): every corrected note, measured before → after, where it comes from and why,
  A and B of just that note, and "take back".

The take on screen is analysed first; leaving the editor lets the running analysis finish (it is kept) and drops only what waits.
Opening a take with corrections starts its final render at once, and the other takes that play are fetched in final quality
before Play is pressed.

## Control room

„Reżyserka" (de „Regie", en "Control room"; `ui/regie/`, 2026-12-26) is the first screen of a session in which something was
sung. It answers one question, *what next?*, and works like a recording producer: it puts the best version together, plays it,
notes what the singer marks, asks short questions, and says what to sing again and how. The editor stays for detailed work.
Address: `…/<session>/rezyserka/<voice>/<odsluch|uwagi|pytania|powtorki>`.

**Places** (2026-12-27, `dsp/regie/places.ts`): what the singer hears, marks and sings again is a line of 3 to 8 s, never cut inside a word or a
melisma. It ends at a rest, a breath mark, the punctuation of the words, after a long note, else between two words. The borders can be corrected
by hand, once for all voices of the session. A **card leads to the word**: the doubtful word stands between its neighbours, the loop is the
word with a little around it (at most 4 s), and only this piece is rendered. **Sing again** asks for the marked words with a lead-in and
puts in only these; where no clean cut is near, the cut goes outwards to the next one and says how far (`stretchFrom`).
**Entries from before the lines** (2026-12-28, `dsp/regie/older.ts`): a voice without rests used to be one phrase, so its marks, locks and
places to sing again were kept with the span of the whole song. One that holds the middle of more than one line is read at the line of its
note (a lock at the line of the mark that was settled with it; what names no note stays). Opening the control room writes nothing: the
corrected entries go in with the next step, and Undo takes both back.

**An octave lower is not the wrong place** (`dsp/align.ts`): takes sung an octave away are matched by their course and their words;
only a take whose notes lie elsewhere in time is "matched to the wrong place".

**The order of repair** for a weak place: leave it → another take of the phrase → another take of a part of it (only with a
clean cut) → a small correction (at most 35 ct, 3 dB, never timing) → sing it again. What the singer decided is never touched
by an automatic step.

**Which take** (`dsp/takes.ts` `planComp`, `factsOf`): every phrase of every take has two values, *as sung* and *after a gentle
correction*, and the cost of that correction; the choice uses the second minus the cost, so a clean phrase 14 ct flat beats a
clipped one in tune. The best complete take of a section is its base; leaving it costs. The path over all phrases is found by
dynamic programming with a cost per change of take: the jump in level, pitch and spectrum at the cut, how far the two takes
differ in tone and room, and the place of the cut (silence, before a stop consonant, beside a breath, in a noisy consonant;
never inside a vowel or a transition, never a doubled or halved breath). A take with 40 % or more of its notes 400 ms off or
unsure is matched to the wrong place: it is said, offered to be matched again, and not scored. The **confidence** of a choice is
its lead over the next best take; below 0.5 it becomes a question.

**One screen after another**, all drawn from one view (`room.ts`, a class outside React):

| screen | what |
|---|---|
| map (`HomeView`) | one tile per phrase with its words and one of five states (good, chosen by you, question open, sing again, not recorded) as colour, icon and word; one big next step; the minutes left from the singer's own pace; "enough takes" per section (4 to 8 good ones) |
| listening pass (`ListenPass`) | space plays, **Enter or a tap on the big surface: something is wrong here**, B: beautiful, keep it; playback goes on. The press is traced back (0.2 to 2.5 s) to the likeliest note by its suspicion and the singer's own reaction time (`dsp/regie/marks.ts`) |
| marks (`MarkCards`) | each mark as a card in a loop: the fault in one sentence, the best remedy already prepared (A now, B remedy), 1 take it, 2 another, 3 sing again, 4 leave it, ← → the wrong spot, chips. A cut or a correction of the Cantorium at that spot is suspected first |
| questions (`QuestionCards`) | two versions, 1 and 2 in random order, equally loud (BS.1770), switching at the same place; 1, 2, 0 no difference (the more natural one), N neither. One kind of difference per question; at most 12 in a sitting, 3 rounds per place, 4 questions about corrections per voice |
| sing again (`RetakeRoom`) | the list, joined and ordered kindly (easy places first, high ones not in a row), each with why and how; one press, then hands-free rounds: the voice from two bars before, the recording by itself, a verdict and at most one hint, a pause, again. The best round is compared once and only then put in place |

**What is heard first** (2026-12-29). A card plays the voice *as it is now* as soon as its own take is here; the remedy is made beside it and
joins as B. Nothing waits for what is not heard: alone, the other voices are fetched behind the playing sound, one after another; only "with
the other voices" waits for them, and a change back to "alone" ends that wait. A corrected piece is rendered here (a few seconds of it), the
kept render of the whole take is only fetched when that fails. While a take is analysed, a second worker opens takes for the cards
(`analysis/client.ts`, `beside`). Every piece made as sound is kept for the sitting, and the next card is made ready while this one plays
(`ControlRoom.hear`, `warm`). The play button says what it waits for (recording, correction, other voices), offers another try when a file does
not come, and never claims to play when the browser still blocks sound because the page was not touched yet: one press then plays.

**On without deciding** (`dsp/regie/turns.ts`): ‹ and "Next" beside "2 of 6" (Page Up, Page Down) go to another open mark, round and round,
also while everything still loads; the mark stays open. A question that is put off comes again behind the others. The check is
`scripts/cantorium/browser/ui-wait.mjs`: slow files, files that do not come, an untouched page, an analysis beside.

**The review** (entry kind `review`, one per track, `store/review.ts`): marks, answers, locks, the retake list, the pace, the
last summary, and up to 25 steps back. Every action is one write and one Undo; Undo restores comp, corrections, places, lists
and what was learned exactly, and leaves alone what was changed in the editor since. A phrase whose take differs from what the
control room last put together was changed by hand and counts as decided.

**Learning** (`dsp/regie/prefs.ts`): a logistic (Bradley–Terry) model on the differences of the compared versions (pitch, timing,
stability, tone, cuts, corrections), pulled towards the defaults, kept in the singer's voice profile. It shifts the weights of
later choices and the strength of corrections, is shown in words, and can be forgotten. It never changes a decision.

Every number (reaction, limits, rounds, the 400 ms) is in `dsp/regie/constants.ts`.

**Simple versions, on purpose.** A cut inside a held vowel (pitch- and phase-matched) is not built: where there is no clean cut the
whole phrase is changed or sung again. Moving a single phrase in time is not built either (a comp segment has no shift of its
own): a whole take can be matched again, a phrase comes from another take. The tone of a take is taken from the features the
analysis keeps (level, room, brightness, sibilance), not from a new average spectrum. "A lower key for practice" and "only the
rhythm" are said as advice; the link leads to the practice page. Beauty and emotion are not measured: that is what the
questions are for.

**Other tools considered, none built.** Comping in a DAW (Logic Quick Swipe, Cubase lanes, Ableton take lanes) is fast by hand
and the model for swiping, but does not know the score. Cloud services (e.g. Wondera) would take the recordings out of the
sealed area. Models that predict listener ratings of singing (SingMOS, SingMOS-Pro, arXiv 2510.01812) were trained mostly on
synthetic singing and, as far as known, neither on Polish nor on choral singing; they do not judge takes here. A possible later
experiment is an artefact alarm for corrected versions. The way out stays open: all takes of a voice and the chosen version as
aligned WAV files (Mix → Exports).

Sources of the method: comping advice from Sound on Sound, Splice and Yamaha (four to eight takes, start from the best whole
take, where to cut, one phrase in a loop, start a few lines earlier); pairwise listening (Webb and Picinali 2025, arXiv
2508.17840); robust sorting from comparisons (Maystre and Grossglauser); equal loudness in A/B (MeterPlugs); the join cost of
unit-selection synthesis (Vepa and King 2005).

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

Exports: takes dry or processed as WAV or FLAC (24-bit / 48 kHz), **all takes of a voice as sung with the chosen version as a
ZIP of WAV files that begin together** (`ui/exports/aligned.ts`, at the takes' own rate, sample for sample), stems, the mix as WAV and MP3, corrected notes as MIDI, the
deviation report as CSV and as a printable page (PDF through the browser's print).

## Finished voices (2026-12-27)

"Finish this voice" on a row makes the chosen takes, cuts and corrections **one file** (`store/finished.ts`): FLAC 24-bit, mono, 48 kHz, the voice alone
without the effects of the mix, sealed beside the takes, which stay as they are. All finished voices of a session begin at the same moment (one second before
the first beat) and are equally long (`SessionDoc.span` only grows; shorter ones are padded with silence), so any choice of them fits together.
The file says who is heard in it, also when a cut brought in somebody else. When a take, a cut or a correction changes, the row says "changed since then"
and offers to finish again (a print of what it was made of); nothing is computed by itself. Doubles are finished like every other row.

## Publishing (2026-12-27)

- **Per voice.** "Voices for others" (from a row, or from the mix) shows every row with where its voice stands now. Ticked ones go to the chosen
  Library. The song has one recording there and every track one line; publishing again asks "replace the version of …?" and replaces exactly
  that line, the old files go. The session remembers which line is whose (`SessionDoc.published`); the Library says nothing about the Cantorium.
  A ready mix may stand beside the voices. Fields, player, link and offset: [LIBRARY.md](LIBRARY.md) "Voices of a recording".
- **A voice stands once.** Publishing it into another circle of the same song moves it: outwards ("Show this voice to …") the line
  leaves the addition and stands in the base, its files sealed for that area, in one save with the session; back in the same way. A recording of ours
  that holds nothing any more goes into the circle that still adds to it, or away.
- **A voice is a person.** Before a public area the app asks once per singer: may it be heard by everybody, and which name may stand there (full,
  first, none)? Without a yes it stays inside, also through an import or a changed request. A child never has a name outside the studio's area. Everybody
  heard in a voice or a mix must have agreed. "Take all voices of … out" removes lines, mixes and files of one singer and turns the answer into a no.

## A song of a wider circle (2026-12-27)

The rule is [ARCHITECTURE.md](ARCHITECTURE.md), "Public is the base". A Library is a **base** for a studio when everybody in the studio reads it: the
same area, a public one, or a circle the area's own collections belong to (`ui/libraryScores.ts` `isBaseFor`).

- **Sheet music** (`store/score.ts`) is used where it stands: the session names file and SHA-256 and copies nothing; the device keeps it for work
  without a network. If the work moved to another circle, it is found by the same entry, item and bytes; another file is never taken for it. When a
  newer version stands there, the session says so and asks (it waits while recordings are undecided). A take whose own notes read differently in the
  new version keeps the one it was sung with. A session with a copy of its own opens as before and is offered the one that stands there, with a preview.
- **Finished voices of the base** (`ui/session/baseVoices.ts`) are quiet rows with the name of their circle in the recording screen: heard in the
  headphones there and in the control room, one singer for every voice not sung here, others by choice (kept per device). They are read each time and
  never stored in the session; nobody changes them from here.
- **A mix of both** points at the file of such a voice (`MixDoc.voices`) and copies nothing. Replaced there: the mix says so, keeps the old one while this
  device still has it, and offers the new one. Taken away: it says so and is silent. Moved to another circle: it is the same voice.
- **What I add** (takes, finished voices, mixes) stays in the studio, and in the Library as an addition to the recording of the base. Whoever reads both sees one
  song. A mix with voices of others goes no further than those voices, only with their current version, and the service takes their singers over, so
  that each of them can take the mix out too.

## Models and licences

Code in the Cantorium's bundles is permissive only (MIT, BSD, Apache-2.0, ISC, zlib); no GPL, AGPL or LGPL — Rubber Band is
not used. Model weights may be non-commercial; every model is in the registry (`cantorium/models/registry.ts`) with licence,
size, source, `nonCommercial` and its fallback, and shown in "O programie / licencje". One switch turns every non-commercial
model off; the permissive fallbacks (pYIN, tiers A/B, spectral gating, the vowel/consonant classifier) keep everything
working. Models load lazily, are verified by SHA-256 and kept in Cache Storage; the first download shows its size and progress.
`node frontend/scripts/cantorium-models.mjs` fetches them into the git-ignored `frontend/public/cantorium/models/`.
`frontend/scripts/cantorium/models.mjs` fails when a GPL/AGPL/LGPL artefact is bundled or a model is missing from the registry.

**ONNX Runtime is a file of the registry like a model** (`REGISTRY_FILES`: the models' files and the runtime's six, two
builds of three). "Install from file" takes model files, the archives they come in, `ort/` and the official
`onnxruntime-web-1.31.1.tgz` (its `package/dist/` entries, each checked by SHA-256). The panel shows ONNX Runtime per build
(size, in this browser, in my account); a model that is here while its runtime build is not says exactly that and names the
files to pick, never "model missing".

**Copies in the account.** Every registry file may lie in a studio as a sealed pieced file (the Library's "RCP2" layout, the
pieced routes of `Library.Media.cs`) with one entry of kind `model` (`store/model.ts` `ModelFileDoc`: model, name, bytes,
SHA-256, registry version, uploaded at). The service sees ciphertext and sizes only; studios are never public. The loader
looks in every studio the person can open and takes the first copy whose SHA-256 is the registry's; one studio never holds
a file twice (`models/account.ts`, `studioModels.ts` over the studio stores, `sealedPieces.ts` for the pieces, resumable).
"Zapisz w koncie" uploads what this browser holds, straight from its cache; "Wgraj z pliku do konta" checks picked files,
keeps them here and uploads them in one go; both into the studio whose licences page is open, with progress, a stop the next
press continues from, and the room the studio lacks named in bytes. "Remove from account" per model and per runtime build.

**Load order** (`models/loader.ts` `loadFileFrom`, made local on the page by `models/fetching.ts` before the worker
prepares — a worker has no keys): 1. Cache Storage; 2. the app's own origin; 3. the account (pieces with progress, opened,
checked, cached); 4. `notInstalled`, with "install from file" and the upload offered. A file whose SHA-256 is wrong is refused
(`verifyFailed`) and never cached. The first file kept asks for persistent storage (`navigator.storage.persist()`); the
panel shows whether storage is kept and how much is used, and a copy the browser evicted anyway comes back from the account
with its size shown. Above about 20 MB (the runtime counted) a first download asks first (`ModelOffers.tsx`: "Load" /
"Not now", kept per device). With non-commercial models off, their copies are neither offered, loaded nor uploaded.

## Browsers and devices

Desktop Chrome and Edge first (AudioWorklet, WebGPU, OPFS). Firefox and Safari run the WASM/JS paths; `engine/caps.ts` says
what is missing and the devices page shows it. Phones (and the Android app): play, comment and a rough take; no
calibration wizard, no tier C. Phones are offered only the models phones use — CPU models up to 20 MB (SwiftF0, CREPE tiny,
DeepFilterNet3) and the WASM runtime build; RMVPE, the vocoder, MMS and the WebGPU build are neither offered nor loaded there,
also not from the account (`models/settings.ts` `offeredHere`, `fileAllowedHere`).

## Checks and benchmarks

- `cd frontend && node scripts/app-cantorium-check.mjs [area …]` — areas `score`, `pitch`, `align` (with the placement of
  a take placed 70 ms late as a whole: found, sure, no per-note correction, right after the move), `suggest`, `regie` (the
  control room: choice, marks, questions, retakes, learning, locks, Undo, the round to the sample, the aligned export), `render`,
  `world`, `codec`, `mix`, `engine`, `hearing` (what the singer hears: presets, levels, the real headphone sources per preset on
  the quartet, time labels), `places` (places, focus, cuts, octave), `voices` (publishing, moving, consent), `base` (a session on a public song), `models`, `models-account` (the account copies: install from file incl. the runtime and
  its package, load order, sealed round trip and resume, duplicates, NC switch, phones, the 20 MB question; in Edge SwiftF0 from
  file + account in the worker, then offline; `ORT_PACKAGE=<tgz>` adds the official package), `store`, `aibrief`, `ui` (the Cantorium's CSS classes and custom
  properties shared with no other part — the Cogita contest also uses `ct-`), `browser`, `perf`; part of `npm run app:check`
  (run alone, like the other long checks). Every row is written to `scripts/cantorium/last-results.json` on a full run. Rows listed in
  `scripts/cantorium/gaps.json` print `GAP` (measured, not met, reason given) and do not fail.
- `browser` runs every drive in `scripts/cantorium/browser/*.mjs` in headless Edge (engine, models, the screens; `ui-regie.mjs` goes the whole way of the control room: three takes, two marks, the questions, one
  place sung again into a simulated microphone, finished);
  `browser/e2e-app.mjs` drives the real app against a local API and database and runs only with `CANTORIUM_E2E=1`.
- `node scripts/app-json-cantorium-check.mjs` — the session JSON/ZIP round trip (the `store` area), beside the other
  `app-json-*` checks.
- Own recordings: put WAV files with a MusicXML of the same name into `frontend/scripts/fixtures/cantorium/own/` and run
  `node scripts/cantorium-bench.mjs` (pitch tracker comparison, alignment and suggestion statistics per file).

## Measured

Full run of 2026-12-25 (`last-results.json`): 827 rows, 821 met or only measured, 6 known gaps, no failure. All rows, in
German, are in [CANTORIUM-REPORT.md](archive/CANTORIUM-REPORT.md). Key numbers, against synthetic voices with a known truth:

- Recording: FLAC 24-bit round trip bit-exact; latency from a simulated loopback exact, MLS with noise 0.009 samples off;
  a take cut midway loses 140 ms at most (flush every ¼ s).
- Analysis: f0 centre on stable notes 0.35 ct (pYIN; fused with SwiftF0 or FCPE the same); vibrato rate 0.02 Hz, extent
  8.9 %; notes mapped to the right written note 100 %, onset error median 1.1 ms; a 3-minute take analysed in 4.5 s (Node,
  one core).
- Suggestions: injected errors found 99.1 % (whole chain 98.1 %), on untouched notes 0 % (whole chain 1.1 %); an accepted
  pitch edit leaves 1.5 ct.
- Rendering: empty edit list bit-exact; vibrato kept within 0.03 Hz and 1.1 %; preview of a 1 s note 7.6 ms; 100 notes of a
  3-minute take 0.66 s (tier A); tier B 1 s note at 110 Hz 103 ms.
- Mix: one track chain 3 min 0.82 s, bus of 8 tracks 1.04 s; demo export −1.02 dBTP.

The gaps (`gaps.json`, each with its reason): formants after ±200 ct on high voices (tier A 22.4 %, tier B 12.8 %, target
±5 %), a +2 semitone formant shift that should raise F1/F2 by 12 ± 3 % but raises the farthest one ("u" at 220 Hz,
F2) by 16.6 % (tier A) and 16.8 % (tier B), and the editor's frame time while zooming
8 tracks × 5 min (33.4 ms p95, main thread 27.6 ms; target 16.7 ms) on a software GPU.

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
10. **Formant metric.** The order's ±5 % / 12 ± 3 % formant rows use `formantShift` (`dsp/lpc.ts`): the stretch of the averaged
    LPC envelope within each formant's band, on a log-frequency axis, with a trust rule (a control voice whose formants are
    moved by the same ratio must read within 2 %, a ±1 dB EQ within 2 % of 0). Peak picking (`lpcFormants`) moved by up to
    383 % under a ±1 dB EQ on the synthetic vowels and gates nothing.
11. **Known gaps** (`frontend/scripts/cantorium/gaps.json`): rows measured and not met are listed with the reason; they print
    `GAP` and do not fail the check. Today: the formant targets at 330 Hz after ±200 ct, the +2 st shift on "u", and the
    editor's frame time while zooming on a software GPU. A gap can only be removed, never widened; every other failing row
    still fails.
12. **MP3.** Own Layer III encoder (long blocks only, bits shared within a frame, no reservoir across frames). The first frame
    uses the LAME info-tag layout with the signature "LAME" and a blank version, because ffmpeg and browsers read the encoder
    delay and padding (gapless) only behind that signature. No LAME code is used.
13. **True peak.** A 4× Kaiser-windowed sinc, 16 taps per phase. Content up to Nyquist (synthetic vocal percussion) reads up to
    0.6 dB under ideal interpolation; no extra low-pass before the limiter.
14. **Models.** onnxruntime-web 1.31.1 (MIT). PESTO rejected (LGPL-3.0); FCPE from its MIT export (not the CC-BY-NC-SA copy);
    CREPE tiny only in the full download set; BigVGAN v2 (no pitch input) and pc-ddsp (no published weights) listed, not
    shipped. Tier C only with WebGPU (2.3× real time on WASM).
15. **Undo history** is a studio entry kind of its own, `history` (≤ 200 steps, ≤ 2.5 MB per take).
16. **Studio files** sit in top-level fields (`TakeDoc.file`, analysis, renders, score, room tone), which the Library's
    `ownFiles` does not see; the studio store removes them itself, and moving studio entries is not offered in the UI.
17. **Recording chunks**: plaintext in OPFS under `cantorium/rec/<takeId>/` while recording, a Web Lock per take, so another
    tab never recovers a take that is still being recorded; deleted after the take is saved sealed.
18. **Engine numbers.** Clock drift is corrected from |ppm| ≥ 2; bleed counts as mild from 5 % and clear from 15 %; a take
    includes its count-in (its start may lie before session time 0); the `AudioContext` runs at the input's native rate.
19. **Render at a note's end.** A pitch or drift correction holds to the last frame where the voice stops; at a legato joint
    it hands over to the next note smoothly.
20. **Lyrics A against B** (`dsp/align/lyricCheck.ts`): option A never moves a note that option B placed on a clear onset;
    a disagreement it cannot settle marks the note for review.
21. **A release fall** is suggested as a −9 dB region fade, not as a pitch edit (`NoteEdit` scales only the in-transition).
22. **Vocal percussion on the grid** is done in the mix (`ui/mix/mixAudio.ts` `gridVp`) and needs a score.
23. **Denoise model** (DeepFilterNet3) is opt-in per track with a preview that shows how deep it cut into the voice; the
    chain's own spectral gating plays until its result is there.
24. **Formats.** Mix and exports at 48 kHz; WAV and FLAC 24-bit; MP3 320 kbps (192 kbps as a choice); the report CSV is
    comma-separated, UTF-8 with BOM, CRLF, dot decimals.
25. **AI brief limits.** 30 sessions (newest first), 120 notes per track, 8 open items; pitch names as sounding pitch in
    English; never audio, file ids or singers' names.
26. **Code comments** are in English, like the newer modules; [ARCHITECTURE.md](ARCHITECTURE.md) still asks for German.
27. **No phase commits.** The owner's checkout is committed by the owner; the work stays uncommitted on `main`.
28. **One studio opens at once.** An area has one Cantorium, so its menu entry opens that studio's home; the list of every
    readable studio is behind `?wszystkie`.
29. **Headphone mix while recording**: a voice that already has a take plays that take dry instead of its guide; a voice
    without one plays its guide; the singer's own guide can be switched off. With the recorded tracks switched off, a
    recorded voice is heard as its guide again (decision 47).
30. **Devices.** Without a calibration the browser's own latency figure is used (and shown as such); the wizard's "checked"
    marks stay valid for 12 hours; room tone is one click, with "keep anyway", "again" and "not now".
31. **Bleed removal** is done on request and makes a new take; the recorded take stays as it was.
32. **Voice colours** are palette slots `v1` … `v8` in `TrackDoc.color` (`ui/voices.ts`), given in order when a session is
    made; every screen, the editor's roll included, draws a voice in its slot's colour.
33. **The editor on a software GPU** draws on CPU canvases (see "Editor"); its frame times were measured in headless Edge on
    SwiftShader, which costs about 17–22 ms per presented frame by itself.
34. **The live tracker** (karaoke line while recording) is an own streaming YIN (`dsp/live.ts`, 10 ms frames, 48 → 12 kHz)
    beside the capture; SwiftF0 runs only on whole windows and PESTO is LGPL. It drops analysis frames when behind, never audio.
35. **A harmony fitted to its guide** follows the guide's timing only; the pitch pull is on by default for doubles alone.
36. **Neural pitch trackers never give the value.** Fused with pYIN (`dsp/f0.ts`), they vote on voicing and octave; the pitch
    is pYIN's wherever it has one. Measured on the stable synthetic notes: pYIN within 0.4 ct, SwiftF0, FCPE and CREPE tiny up
    to 16–30 ct off (worst at 42–45 Hz).
37. **After a take the playhead goes back to where the take began**, so "Record take n" right away records the same passage
    again (the retake is the common next step; the armed track stays armed too). The new take plays at once; hearing it does not
    move that place (`SessionTransport.listen`), a seek meanwhile does.
38. **A calibration run without a clear echo** is listed as such, not with its numbers (`CLEAR_RUN`, peak ≥ 3 times the rest).
39. **The account step runs on the page.** A worker holds no keys, so the page makes every file local (cache → origin →
    account) before it asks the worker to prepare; the worker reads the cache and keeps its origin fallback. The page also
    chooses the runtime build and tells the worker (`ortProtocol.ts` `build`; an older page leaves it out).
40. **"About 20 MB" counts the whole first download** of a model, its runtime build included. Without a yes on this device the
    part goes on with its fallback and an offer stays in the Cantorium's shell; a yes is kept per device, so an evicted copy comes
    back by itself. Only the model a task would pick is offered, not every reachable one.
41. **Phones**: CPU models up to 20 MB and the WASM build only (`PHONE_MODEL_MAX`). FCPE (48 MB) is left to desktops.
42. **Where uploads go**: the studio whose licences page is open (a studio I only read cannot take them). The loader reads
    every studio I can open, so one upload serves every device and everyone of that area.
43. **"Remove from account"** removes the copies from every studio I may write in that holds them; copies in studios I only
    read stay.
44. **Two copies of one file in one studio** (two devices uploading at once) are tolerated: the older entry counts, removal
    takes all of them with their files.
45. **An interrupted upload** is kept on the device per studio and file for 20 hours (the service keeps parts a day); the next
    press sends only the missing parts under the same file id and key. If saving the entry fails, the uploaded file is removed.
46. **Room is checked once per upload run**: before anything goes up, the sum of the sealed sizes is compared with the
    studio's limit (when the service says it) and the message names the size needed; a later refusal of the service is shown
    the same way.
47. **What I hear while singing** (the owner asked for "only my own voice, the preparation of my voice, and so on"): read
    "preparation" as the guide of the voice being sung ("my part"). Five presets set the voice sources only and keep the levels;
    any other mix reads "my own mix". The click stays the session's metronome (shown beside the sources, not part of a preset),
    because it is stored with the session for everyone, while the choice of sources is kept per device (the headphones are the
    device's). The choice applies to takes; playing back outside a take still plays the whole session at the chosen levels, so
    Play is never silent. The default is the mix as it was before (no monitor, the other voices, the recorded tracks). Choosing
    a preset never opens the microphone; the armed track's monitor button still does.
48. **A take shifted as a whole is one move, not a correction of every note** (the owner: "during the correction everything is
    shifted"). The timing arithmetic was right (recording and mix on one sample clock, the analysis, render and editor
    mappings checked to ~1 ms); what was wrong was the latency of uncalibrated devices: the browser's estimate misses the input
    latency in Firefox and the buffer of a chosen output there, so takes sat 20–100+ ms late and every note was offered a
    timing correction that would have stretched every vowel. Now the analysis measures where the take sits as a whole
    (`dsp/placement.ts`), judges every note's timing against that, and the editor offers to move the take. The thresholds:
    at least 6 confident notes, at least 20 ms, at least 2/3 of the notes on that side, and the median beyond three standard
    errors — a singer's scatter (±40 ms per note) alone is never taken for a take-wide offset (checked: a take placed right
    reads 0.5 ms, not sure). A whole take really sung late is treated the same way (moving it is the better correction: no
    vowel is stretched), and the voice profile no longer learns a device's latency as "late onsets". The learned latency is
    the take's latency plus the measured lag, kept on this device per pair of devices like a calibration but undated; a
    calibration always comes first, and the input bar can forget it. Moving a take is offered, never done by itself.
49. **The editor says what it does and what is heard** (the owner: "I don't know whether something is loading, whether everything is
    corrected, whether I only hear the quick corrections"). Real faults behind it: an editor left and opened again waited on an
    analysis that had been stopped ("waiting 0 %"), a listener joining late heard no stage, and a take opened with corrections
    played the quick version until the next change. Choices: the overview is the first panel; nothing that changes the sound
    runs by itself — choosing takes and accepting corrections are each one press, with one Undo; the batch takes only
    suggestions that are clear, surely measured (≥ 50 %) and heard; the scores and the choice of takes are unchanged, only
    explained. On a phone the overview joins the suggestions.
50. **The control room is the first screen** once something was sung (order "Regie", 2026-12-26); the recording tab stays first for
    an empty session. It has its own player, so the transport bar is not shown there.
51. **The Cantorium puts the voice together only when told to** (one press, one Undo), although the order lets sure choices be
    made silently: nothing that changes the sound runs by itself (decision 49). A take recorded later makes "put together" the
    next step again; takes of the retake room do not, they were compared one by one.
52. **An answer settles its phrase and nothing else**: all other phrases stay exactly as they are, "no difference" settles it too.
    What was learned reaches other phrases only when the voice is put together again.
53. **Four questions about corrections per voice** (as sung or corrected, light or full). Otherwise nearly every phrase asks the same
    question about the singer's taste. A phrase settled on a mark card is not asked about.
54. **A correction costs more than one clean patch** (12 points for a full 35 ct note), so that another take comes before a correction.
55. **"Cannot be made out" instead of "missing"**: a note far beside the written one is not matched at all, and the Cantorium cannot
    tell whether it was left out or sung wrong. It says only what it knows.
56. **What was learned lives in one nameless profile per studio** unless the voice names one: the owner sings every voice.
57. **Steps back are not exported**: a session file carries marks, answers, locks and the list, not the history of Undo.
58. **Commits.** The order asks for one per phase (an exception to decision 27). Phase 1 has its own; phases 2 to 7 went into one commit of
    the owner's (`e9f45e5da`), the speed of the choice and the report into a last one. History is not rewritten.
59. **The choice must be quick, because it is asked again for every question** (`regieFacts`): a cut looks only at the notes around its
    window, and the noise floor and the tone of a take are measured once per analysis. Eight takes of 40 phrases: about 0.2 s, was 5 s,
    with exactly the same result.

### From the two orders of 2026-12-27

60. **"Keep" always puts the recording in place**, as recording did before; one Undo takes it out again. Discarded ones can be taken back for ten minutes.
61. **An unnamed singer is no difference.** The first name given to a row also names the takes sung on it until then. Changing singer or octave later
    does not touch them.
62. **The choice of a take by hand in the editor stays free**, also of a take sung otherwise; only the automatic choice keeps to the row.
63. **Finished voices begin one second before the first beat and end three seconds after the score.** The length only grows, so files made earlier
    still fit; a voice finished before is padded when it is used beside a longer one.
64. **One small format for listening** (MP3 128 kbit/s mono), because every browser and the Android app open it. The lossless file lies beside it.
65. **All voices sound from memory on one clock** instead of as streams: that costs memory (about 23 MB for a voice of two minutes) and makes the offset zero.
66. **Everybody heard must agree**, also in a cut or in a mix. The answer belongs to the studio; it does not travel with a session file.
67. **An imported singer with the same name is the same singer** in that studio.
68. **Publishing to a public area needs the new service** (0162). With an older one the app says so and publishes nothing there.
69. **Sheet music is used without a copy only when everybody in the studio can read it.** Otherwise a colleague in the studio would find a session
    without a score.
70. **Which voices of the base I hear is a matter of this device**, not of the session; otherwise two singers would switch each other's headphones.
71. **A mix never plays a voice that was taken away**, even where this device still has the file: the "no" of a singer counts more than the mix.
72. **Whoever may not write in an area can still take their singer's voice off the public page there** (the declaration goes, the file stays with
    those who look after it).
73. **The editor fits its view again when the analysis arrives**, as long as nobody has moved it; before, high notes could lie above the
    picture until "Fit" was pressed.
