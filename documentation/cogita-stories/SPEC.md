# Cogita: story episodes on flows — slides with audio, video, images and text–audio sync

(The owner's spec of 2026-12-13, verbatim except: every `docs/cogita-stories/` is `documentation/cogita-stories/`, because
`docs/` is the committed frontend build and must not be touched.)

You are working in the Recreatio codebase. Goal: an interactive story (reference example: "Sowa z rysą", section 8) can be **imported in one go** and then **read as text or played as an audiobook**, with images, music and video on slides, text highlighted in sync with the audio (karaoke), paths that split and rejoin, and questions the learner answers on behalf of the characters.

Important boundaries:
- **Everything comes in by import.** No new authoring editors are needed beyond what playback requires.
- **The audiobook is produced by the owner outside Recreatio** and imported (audio files + timing). No text-to-speech, no voice settings, no recording tools.
- **Characters belong to the concrete story.** They come in the same import as the story; no world-level character registry.
- **Branching already exists in the world**: flows (graph of steps with exits, choices, conditions, values, help steps). Reuse it. Do not build a second story engine.

Implement in one pass. Do not stop to ask questions; record every judgement call in `documentation/cogita-stories/DECISIONS.md`.

## 0. Verify the current state first

Believed to exist (verify in code, then write `documentation/cogita-stories/DESIGN.md` listing what exists, what is extended, what is new):

- **Flows**: graph `nodes`/`edges`; steps `show`, `line`, `expand`, `opening`, `question`, `choice` (`of` + options), `chapters`, `condition`, `set` (values), `review`, `predict`, `detour`; question exits `right`, `wrong`, `wrong:<tag>`, `partial`; `look` (`dialogue`, `scenes`); `narrators` with character entries (portrait + name above the step); `graphics`/`drawing` with transitions; flows backed by a presentation page storyboard; the learner's place (step, visited, chosen ways, done) persisted per learner.
- **Episodes** (`episodes`): `kind` `audio` | `video` | `story`, linear segments, markers, checkpoints with carry-forward of unasked groups, episode `questions` at a time; questions with `scope: "narrative"` + `owner` = episode count for their group and are never asked outside the episode.
- **Rule today**: a base flow step naming a narrative-bound question is skipped (`layer.boundInBaseFlow`).
- **Media**: audio and video, encrypted, chunked, streamed, offline, shipped in a ZIP (`course.json` + files at `package` paths). Raster images as media: check.
- **World checks for flows** assume a self-study path for one tower (`path.severalTowers`, `path.slidesInRow`, `path.questionsInRow`, `path.noOpening`, `path.longClosing`, `line.ticket`, …).

## 1. Episode flows (the core change)

An episode can be played **through a flow**: `"episodes": [{ "ref": "@…/ep/sowa", "kind": "story" | "audio", "flow": "@…/f/sowa", … }]`.

- The bound flow is an **episode flow** (mark it `"use": "episode"`; the binding is the source of truth). It may ask the questions owned by its episode (`scope: "narrative"`, `owner` = that episode): no `layer.boundInBaseFlow` for them. It may also ask base questions.
- An episode flow is **not a tower path**: it is not a line on the world map, not a unit's path, does not decide tower completion, and the self-study path checks do not apply to it (section 6 has its own checks).
- **Links and checkpoints**: groups are linked by the steps themselves (a question step links its question's group; a slide step links what its slide is `about`; an optional `links` in a step's `config` adds towers/groups/slides explicitly). Episode `checkpoints` can be placed `"after": "<step id>"`. The checkpoint logic stays as it is (offer, carry-forward, closing check, "listen again" now jumps back to the latest step that linked the failed group).
- Answers count exactly as everywhere else. Choices and predictions never count.
- The learner's place in the episode flow uses the existing flow place (step, visited, chosen ways), plus the playback second within the current step (section 3).

Existing segment-based episodes keep working unchanged.

## 2. Media on slides

A `show`/`line` step (and the slide entries they display) may carry:

- `"audio": "@media"` — the narration or dialogue clip of this slide.
- `"music": "@media"` — background music that continues over the following steps until another `music` or `"music": null`; ducked under narration.
- `"video": "@media"` — a video played inside the slide.
- `"image": "@media"` with `"alt": "…"` — a raster image on the slide (alongside or instead of a drawing).
- `"sync"` — text–audio timing (section 3).

Question, choice and predict steps may also carry `audio` (the question read aloud) so the audiobook stays continuous. Reaction slides after `right` / `wrong` / `wrong:<tag>` are ordinary slides with their own audio.

**Speakers**: use the existing narrator/character mechanism of flows (character entries with name and portrait, shown above the step). The characters of a story are entries in the same import. If a per-step speaker is not possible today, add the smallest extension (`"speaker": "@character"` on the step) rather than a new registry.

**Images as media**: extend media to `image/png`, `image/jpeg`, `image/webp` (and sanitized `image/svg+xml`), encrypted, offline, in the ZIP like audio. Reuse an existing image path if there is one.

**One long recording** is also supported: the episode carries one `media` file and each step an `"at": "m:ss"` start (reuse markers), so the owner can import a single audiobook file.

## 3. Text–audio sync (karaoke)

- A slide's `sync` maps spans of its text to times in its audio: inline `"sync": [{ "t": [0.0, 2.4], "text": "Klasa stoi w Jaskini Łokietka." }, …]` (sentence or word level), or a WebVTT file in the package: `"syncFile": "media/sowa-03.vtt"`. For one long recording, one VTT for the episode with cue times on the long file.
- Matching: spans are matched to the slide text in order (ignore whitespace and punctuation differences); unmatched spans are reported by the import, never block playback.
- In **listen mode** the current sentence (or word) is highlighted and the view follows it; in **read mode** tapping a sentence plays from there. Without `sync` there is simply no highlight.

## 4. Two ways to play the same flow

- **Read mode** = the existing flow player plus images, video, music toggle and karaoke tap-to-play.
- **Listen mode**: plays each step's audio and advances automatically when it ends (short configurable pause), music layered and ducked, stops at question, choice and predict steps (playing their `audio` if present), waits for a tap, then continues along the chosen exit. Background playback where the platform allows, lock-screen controls, speed, skip back 10 s, resume at step and second.
- The learner can switch modes at any moment and keeps their position. Steps without audio in listen mode show the text and wait for "Continue" (no synthetic speech).

## 5. Import

Everything in one `recreatio.cogita.course` ZIP: towers and base questions (if not already in the world), the story's character entries, slide entries, narrative questions owned by the episode, the episode flow, the episode with its binding and checkpoints, media items (audio, music, video, images) and VTT files at their `package` paths. Lasting names everywhere, so re-importing a corrected audiobook (new files, new timings) replaces media and sync in place without touching learners' progress.

`check_import` (and the in-app preview) must validate: every referenced medium present in the package or the world and readable; `at`/`sync` times within the medium's duration and increasing; VTT parses; sync spans match the slide text (warning per unmatched span); plus the checks of section 6.

## 6. Checks for episode flows (import preview, `check_import`, `get_world_checks` — one implementation)

- **Must**: unreachable step; a choice whose every option loops back to it (no way on); a question step naming a narrative question of another owner; missing or unreadable medium; sync or `at` past the medium's end.
- **Should**: image without `alt`; in an `audio` episode, more than ~6 minutes of listening without any question/choice/predict step; a question step whose `wrong` exit leads nowhere (no reaction, no way on).
- **Info**: steps without audio in an `audio` episode; music started and never stopped; a branch that never rejoins the main way.
- **Not applied** to episode flows: the self-study path checks (`path.*`, `line.ticket`, map line checks). Narrative questions asked in their episode flow are not `question.untaught`, `question.noTower`, `question.flash`, `layer.boundInBaseFlow`. Add tests that prove both: real problems are found, intentional story structures produce no findings.

## 7. MCP server

1. `get_import_format knowledge-base`: a section "Episode flows and media on slides" with every new key and a small example; update `guide-layers` (an episode can now be a flow).
2. `get_knowledge_setup`: episodes show their bound flow; flows show `use: "episode"`; a per-episode media summary (steps with/without audio, sync coverage, total duration).
3. A new guide **`guide-stories`** that teaches an AI agent to write a good story for this format, not only the syntax:
   - Build in stages and show each to the owner: one sentence → three sentences → three paragraphs → the full story → the interactions. Cut what does not carry the story; every side character has a function.
   - Open in a concrete place with something happening, never with character descriptions; characters show themselves through what they do (profiles may follow after the story).
   - A sympathetic person with something to lose, and a deadline.
   - Something must go wrong and the heroes make it worse: a test that fails for a reason that later becomes the key, an innocent person suffering from their mistake, a false accusation, being caught. A smart villain uses the heroes' half-knowledge against them.
   - Every knowledge moment needs a reason in the plot (called to the board for whispering, a rock needed for a school project); every prop needs a plausible source; check the science (limestone cannot be cast, gypsum can).
   - Interactions: the learner acts as one of the characters; prefer short dialogues of several questions over single ones; a wrong answer is the character's bad luck and another character helps (reaction slide, hint, another try; after repeated failure the story resolves it); dead-end choices teach something and return to the choice; branches are short and rejoin.
   - Rhythm of classic radio-play detective stories: thrown straight into action, calm scenes between peaks, clues lying openly in dialogue, a recap before each decisive moment, a resolution that explains every clue. Write for the ear: real actions and sounds instead of summaries, short spoken lines, distinguishable voices.
4. A complete example **`example-story`** (section 8).

## 8. Reference example: "Sowa z rysą" (Polish, importable, also the test fixture)

Build it as a ZIP course: two or three base towers with base questions (so every narrative question has a base member in its group), the character entries (Jan, Adrian, Piotrek, Pan Zenon, Lisek, pani Nowak, the cave guide, wujek Staszek, Adrian's mother, a police officer, a narrator), slide entries, narrative questions, the episode flow, the episode, placeholder images, and for the first two slides a short demo audio with a VTT file to test karaoke. All other slides without audio (the owner will import the real audiobook later).

**Story.** The class visits the Łokietek Cave in Ojców; the guide explains how the cave formed. For pani Nowak's project each group must bring a rock; the three boys find only rubble until an old man behind them says "go down to the stream, the good ones lie there". They go back to thank him: Pan Zenon has carved owls from the valley's limestone for 45 years, lets Piotrek hold the chisel and mentions he will probably give up after the season. Next to him Lisek sells almost the same owls at half the price; the class buys from Lisek, the boys too. At home Adrian finds the owl strangely light and measures its density against the stream rock. In class they whisper until pani Nowak calls Piotrek to the board; after the lesson she asks them what looks like limestone but is lighter. On Saturday they drip kitchen vinegar on their own owl: nothing. Sure of themselves they return with wujek Staszek and Adrian's mother (local journalist). Nothing fizzes on Lisek's owl; Lisek laughs that the kids do not understand chemistry, drips vinegar on one of Zenon's owls: nothing. He grandly refunds the boys and takes their owl back (removing the evidence). The journalist notes that apparently both sellers sell plaster; the article appears on Monday. In the evening Zenon explains the glaze; on a raw owl the vinegar fizzes at once. They need an unglazed piece of Lisek's material. Sunday evening Piotrek sneaks to Lisek's van, is caught; Lisek calls the police. Held by the collar, Piotrek sees what is in the van and pours his leftover vinegar on a fresh raw blank: no fizz. The patrol arrives, Lisek says "good that you are here, I have a burglar", Adrian answers "we are not burglars, we show you he is a cheat". The van holds plaster sacks and moulds with the same scratch on the ear. Lisek refunds everyone and closes the stall; on Monday the paper prints the true story.

**Interactions, mapped onto flow mechanics** (a dialogue = several question steps in a row, each with `right`/`wrong` exits to reaction slides spoken by a character; a retry = `wrong` → help slide → back to the question, counted with a value, after the second failure a "resolve" slide where a friend solves it and the story goes on; a dead end = a choice option leading to a slide and back to the choice):

1. Cave — dialogue as Jan with the guide: what the rock is and where it comes from; how rainwater with CO₂ dissolves it; how stalactites form.
2. Slope — dialogue as Piotrek: sorting samples (limestone, flint, sandstone, quartzite) by scratching, fossils, fracture; the shiny flint makes Zenon laugh and step in.
3. Kitchen — as Adrian: mass, volume by displacement, density of the owl (≈1.2 g/cm³) and the rock (≈2.7 g/cm³), comparison with a table (limestone 2.6–2.7, gypsum ≈2.3, cast plaster ≈1.0–1.3).
4. Blackboard — dialogue as Piotrek: main compound of limestone; the equation with hydrochloric acid from blocks; which gas; how to detect it (limewater).
5. After class — dialogue as Jan: chalk, marble, granite or gypsum — which looks like limestone, is lighter and does not fizz; why plaster can be cast and limestone cannot.
6. Confrontation — predict step: what happens when Lisek pours vinegar on Zenon's owl (ungraded; nothing happens).
7. At Zenon's — dialogue as Jan: what a glaze is; why Zenon needs it (rain dissolves limestone — back to beat 1); why the test failed; what a fair test needs; predict on the raw owl, then it fizzes.
8. Planning — choice as Adrian: buy another owl (refused, back), break our owl (Lisek took it back, back), police again (nothing new, back), get his raw material (on).
9. At the van — dialogue as Piotrek, the learner as his whispering helper: which things in the van are needed to cast plaster figures; the casting process in order (powder + water → paste → mould → sets in minutes and gets warm → demould → dry → glaze); what "no fizz on an unglazed blank" means.
10. Police — as Adrian: build the argument for the officer from sentence blocks; on a wrong order the officer asks "and why did the old man's not fizz either?" and the learner gets another try.

## 9. Order and finish

1. DESIGN.md after verifying section 0.
2. Episode–flow binding, narrative questions allowed in their episode flow, checkpoints after steps, links from steps.
3. Media on steps, images as media, music layer, one-long-file mode.
4. Sync (inline and VTT) and karaoke in both modes; listen mode in the flow player.
5. Import and `check_import`; checks of section 6 with tests.
6. MCP: format section, setup output, `guide-layers` update, `guide-stories`, `example-story`.
7. Full test suite; existing flows, episodes and `example-layers` behave exactly as before.
8. `documentation/cogita-stories/SUMMARY.md`: what was built, where, how to import `example-story` and try both modes, open points.

Follow the project's conventions: i18n (pl, en, de), lasting names, encryption of all user data, offline, backward compatibility.
