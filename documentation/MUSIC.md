# Music — the shared score core

2026-12-25. `frontend/src/app/music/score/` reads scores (MusicXML, `.mxl`) into one model, turns its quarter notes into
seconds, plays voices as a guide and writes MIDI. **It is the only score parser of REcreatio.** The Cantorium records against
it now; the music feature of the Scriptorium (engraving, the music editor, the practice player — not built yet), Library
`score` works and Cogita episodes with music build on it later instead of writing a second one. Everything here is pure
TypeScript without the DOM: it runs in the app, in a worker and in Node (the checks).

| file | what |
|---|---|
| `score.ts` | the model (contract): `Score`, `ScorePart`, `ScoreVoice`, `ScoreNote`, `TempoPoint`, `TimedNote` … |
| `xml.ts` | a small XML reader (tokenizer → element tree); no `DOMParser` |
| `musicxml.ts` | `parseMusicXml(text)` — MusicXML → `Score` |
| `mxl.ts` | `readScoreFile(bytes, name)` — `.mxl` / `.musicxml` / `.xml` bytes → `Score` |
| `tempo.ts` | the tempo map, beats, `voicesOf`, `timedNotes` |
| `guideSynth.ts` | `renderGuide`, `renderClick`, `referenceTone` (headphone mix) |
| `midi.ts` | `encodeMidi(tracks, tempo)` — a Standard MIDI File, format 1 |

## The model

A `Score` has parts (`ScorePart`: name, abbreviation, `percussion`, `transpose`), each with voices (`ScoreVoice`: part, voice
number, staff, a readable name — the part's name, with an ordinal when the part has several voices) holding notes in time order.
Times are **quarter notes from the start**; `measures` give every measure's 1-based index, printed label, start and length.
`tempo`, `times`, `keys` and `dynamics` are lists by position. A `ScoreNote` is a note, a rest (`midi: null`) or a percussion
hit (`unpitched`, `midi` = the staff position's pitch, `sound` = the score instrument's name such as "Kick"). Its id
`<part>/<voice>/<index>` is stable across re-parses of the same file. Ties stay on the notes (`tieStart`/`tieStop`); merging
is `timedNotes`' job.

## What is read from MusicXML

Partwise 3.1/4.0; a timewise file is regrouped partwise first. Read:

- part list: names, abbreviations, score instruments (percussion sounds); percussion parts by `<unpitched>` or a percussion clef;
- `<divisions>` and its changes, `<backup>`, `<forward>` (an invisible rest), voices and staves;
- notes: pitch with `<alter>` (fractional alters give fractional MIDI), unpitched display position, rests, chords (the highest
  note is the note, the others go to `chord`), grace notes (duration 0, `grace`), cue notes (skipped, time moves on), ties from
  `<tie>` and `<tied>`, tuplets through their durations;
- lyrics: the first verse (`number="1"`, else one ending in `verse1`, else the first used); syllabic, text, `<extend>`;
  elisions join their syllables with the elision's text or "‿" (syllabic from the first and last syllable);
- dynamics: `<dynamics>` marks (`p`, `mf`, `sfz`, `other-dynamics` text) and `<sound dynamics>` (a percentage of forte = MIDI
  90) as the nearest mark by MIDI velocity; wedges as marks `crescendo`, `diminuendo`, `wedge-stop`; each note carries the
  mark in force in its part (`dynamic`, wedges left out);
- tempo: `<sound tempo>`; without it a `<metronome>` with its beat unit and dots (♩. = 60 → 90 quarters per minute); metric
  modulations are not tempi. Before the first mark: 120, unless that mark stands in the first measure;
- time signatures (`3+2` beats summed), key signatures (from the first pitched part, at concert pitch), measure numbers (an
  implicit pickup keeps its label "0"; a measure's length is what its parts fill, so pickups need no flag);
- transposing parts: `<transpose>` (chromatic + 12 × octave-change) → `ScorePart.transpose`; **notes are stored at SOUNDING
  pitch**. `<clef-octave-change>` does not move notes (pitches under an octave clef are already the sounding ones);
- title (work title and movement title, both when they differ, else a title credit), composer, lyricist (or poet).

Not read: repeats, voltas, D.C./segno jumps (**repeat barlines are not expanded** — a score is played as written once),
articulations, slurs, fermatas, ornaments, layout, MIDI instruments, later verses. Errors are stable codes for the UI to
translate: `score.badXml`, `score.notMusicXml`; for files also `score.notZip`, `score.zip64`, `score.zipMethod`,
`score.zipBroken`, `score.mxlNoRoot`, `score.inflate`.

**Files.** `readScoreFile` treats a zip as `.mxl` whatever its name: `META-INF/container.xml` names the root file (else the
first MusicXML entry); stored and deflated entries; deflate by `DecompressionStream('deflate-raw')` (browsers, workers,
Node ≥ 18), Node's zlib only where that is missing. Text: a BOM decides (UTF-8, UTF-16 LE/BE), else the XML declaration's
encoding, else UTF-8. ZIP64 is not read.

## Tempo map

`TempoPoint`s are quarters per minute from a position on, piecewise constant, so `secondsAt` / `quartersAt` are exact
inverses (round trip error ~1e-14). Before the first point its tempo holds (negative times for count-ins work). Beats count in
the time signature's beat: the denominator, or a dotted beat in compound meters (6/8 → 2, 9/8 → 3, 12/8 → 4). `beatOf(score, q)`
gives the measure index, its label and the fractional 1-based beat; a pickup (first measure, shorter than its signature) ends
on the last beat (a one-quarter pickup in 4/4 is beat 4). `beatGrid(score, fromQ, toQ)` lists the beats (accent on bar starts)
and goes on past the end with the last signature; `countIn(score, from, bars)` is whole bars of the signature and tempo in
force at `from`, ending at `from`.

`voicesOf` lists the pitched voices first (score order), then the percussion voices. `timedNotes(score, part, voice)` is what a
singer is expected to sing, in seconds: ties merged (the first note's id, lyric and dynamic), rests left out, melisma notes with
neither lyric nor syllabic, a chord as its top note, `index` = position in the list. **Grace notes** sound on the beat and take
their time from the main note after them: 1/8 of it, at most 60 ms, a run of graces at most half of it; `measure`/`beat` stay
where a note is written, `start`/`startQ` where it sounds.

## Guide synth

`renderGuide(notes, sr, { a4, levelDb = −18, timbre, attackMs = 30, releaseMs = 80, dynamics = true, length })` — additive tones
from band-limited wavetables: `soft` (6 partials falling ~1/n²), `bright` (12 partials ~1/n^1.15), `hum` (3 partials); partials
above 0.45·sr are left out. Exact pitch on the session's A4, no vibrato, ADSR (linear attack, decay to 0.8 in 120 ms, quadratic
release). Dynamics shift the level mildly (pp −9 … ff +4 dB around mf). Unpitched notes become kick (F4 and below), snare (to
C5) or hat hits. `renderClick(score, sr, from, to, { sound: 'wood' | 'beep' | 'soft', levelDb = −18, accentDb = 4,
countInBars })` — every click starts at full level on its beat's sample; with a count-in, sample 0 is the first count-in beat
and the output is `countIn(…).seconds` longer. `referenceTone(midi, sr, seconds, a4)` — nearly pure, 40 ms attack, 150 ms
release, peak −12 dBFS. All deterministic, mono `Float32Array`. A 3-minute guide renders in ~60 ms in Node (budget 300 ms).

## MIDI

`encodeMidi(tracks, tempo)` writes format 1 at 960 ticks per quarter: track 0 the tempo map (or 120 bpm when `tempo` is null),
then one track per input track with its name, its own channel (pitched tracks 1–9, 11–16 in order; `percussion: true` → 10),
RPN 0 = ±2 semitones, and a pitch bend before each note that is off its key by ≥ 1 cent (`cents`, or a fractional `midi`;
beyond ±200 ct the key moves). Velocity default 80. Bends assume one note at a time per track, as a sung voice is. Times are
rounded to half a tick at most (≤ 0.5 ms at ♩ ≥ 60); bends to 0.013 ct.

## Sheet music as pages (2026-12-28, `frontend/src/app/music/sheet/`)

`openSheet(file, kind)` gives the size of the pages of a file and one page at a time as a picture (WebP, long side 2300 dots). The big screen and „Share by link" (LITURGY.md) use it, because the PDF view of a browser prints, saves, cannot be led to a page and is missing on many phones.

- **PDF** (`pdfFile`, `pdfFonts`, `pdfDraw`, no dependency): cross-reference tables and streams, damaged tables, Flate, LZW, ASCII85, ASCIIHex, run length, JPEG, scans in CCITT group 3 and 4 (`fax.ts`); TrueType, CFF, Type 1 and Type 3 fonts from the file, the standard fonts from the device; paths, clips, forms, simple transparency, stamps.
- **It draws right or not at all.** What it does not know (a password, a font that is not in the file, JPEG 2000 and JBIG2, patterns, soft masks, a photograph in four inks) throws `PdfUnsupported`; the screen then uses the browser's own view, and a link asks the sender.
- **Photographs and scans** (every picture kind the browser opens) are drawn again, so place and camera data do not travel.
- **MusicXML and MIDI have no pages**: nothing here draws notation. The window says so; a PDF beside it goes along.

Checked by `app-share-link-check`: a PDF printed by the browser against the page it printed, small files made by hand, and what must be refused.

## Fixtures and checks

`frontend/scripts/fixtures/music/` holds own music and words (free to use; the owner's numbers are not in the repository):

- `cantorium-quartet.musicxml` — S, A, T, B + VP (kick, snare, hi-hat on a percussion staff), 16 measures, G major, 4/4 ♩=92 →
  3/4 ♩=76 at m. 9 (`<sound tempo>` + `<metronome>`), ties across bar 8/9 (through the tempo and time change) and 4/5, a dotted
  rhythm, a rest, a melisma with extend, Polish lyrics with begin/middle/end/single, p (with `<sound dynamics>`), mf, f, a
  crescendo wedge, a tenor written an octave up (`<transpose>` −12) that changes its divisions;
- `cantorium-two-voices.musicxml` — two voices on one staff with `<backup>`, a pickup "0", a chord, a grace note, triplets,
  `<forward>`, repeat barlines (not expanded), a dotted metronome only, `<sound dynamics>` in a measure;
- `cantorium-quartet.mxl` — the quartet zipped (`node scripts/cantorium/make-mxl.mjs` writes it, byte for byte the same each run).

`node scripts/app-cantorium-check.mjs score` (`scripts/cantorium/score.mjs`) checks the counts, ties, tempo, lyrics, the .mxl
and encodings, robustness (comments, CDATA, entities, DOCTYPE subset, unknown elements, odd attributes, timewise), the parse
speed (200 bars × 8 parts, 12 800 notes, 3 MB: ~110 ms steady, budget 300 ms), the guide's pitch (±0.3 ct measured, A4 = 440
and 442), click positions (±0.5 sample) and reads its own MIDI back.
