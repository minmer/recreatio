# Orbis: what an author writes (contract for import and export)

Five documents: the world's data, one region, one tower, filters (what belongs to a class or a topic), and stories. All of them together with sounds and pictures fit into one ZIP. Shares and losses are percent. Names are lower-case letters, digits and `-`,
unique per layer (towers, regions) or per tower (groups, questions, entrances, slides, bridges, pictures). Computed values never appear and are
refused by name (`height`, `position`, `reach`).
**The world's `title` is only a suggestion for something new; a world that exists keeps its name** (the owner renames it by hand; the short name stays).

```jsonc
{ "format": "recreatio/orbis-world", "version": 1, "part": "orbis", "collection": "physics", "state": 12,
  "world": { "title": "Physics", "language": "en", "audience": "…", "viewpoint": "…",
             "spacing": { "first": 1440, "growth": 5, "locked": false },
             "cityLevel": 2,
             "shelves": [ { "name": "lex", "part": "lexicon", "library": "<id>" } ] },
  "regions": [ { "name": "mechanics", "title": "Mechanics", "question": "Why do things move?", "in": null } ],
  "remove": { "regions": ["old-region"] } }

{ "format": "recreatio/orbis-region", "version": 1, "part": "orbis", "collection": "physics", "state": 12,
  "region": { "name": "newton", "in": "mechanics", "title": "Newton's laws", "question": "…" },
  "towers": [ …tower… ], "remove": { "towers": ["wrong-one"] } }

{ "format": "recreatio/orbis-tower", "version": 1, "part": "orbis", "collection": "physics", "state": 12, "region": "newton",
  "tower": {
    "name": "inertia", "title": "Inertia", "minutes": 5,
    "slides": [ { "name": "what", "text": "…" } ],
    "entrances": [ { "name": "from-motion", "needs": ["uniform-motion"], "slides": [ … ] },
                   { "name": "from-history", "needs": ["galileo"], "slides": [ … ] } ],
    "groups": [ { "name": "law", "title": "States the law" }, { "name": "examples", "title": "…" } ],
    "questions": [ { "name": "why-bus", "groups": ["law"], "covers": { "uniform-motion/speed": 60 },
                     "ask": { "form": "one", "prompt": "…", "options": ["…"], "correct": 0 },
                     "mistakes": [ { "answer": "…the wrong option…", "loses": { "law": 80 } } ] } ],
    "bridges": [ { "name": "to-momentum", "to": "momentum", "slides": [ … ] } ],
    "rests": [ { "on": "lex:inertia", "role": "explains" } ],
    "remove": { "questions": ["old"], "groups": [], "slides": [], "entrances": [], "bridges": [] } } }
```

- **References:** `tower`, `tower/group`; in another layer `handle:tower/group` (`handle` of that layer's world). A short name means the own
  layer first, then the layers beneath, from the top down.
- **Additions to a base:** a region or tower written `physics:newton` / `physics:inertia` is the base's. Then only additions are allowed:
  `groups`, `questions`, `entrances`, `bridges`, `slides`, `rests`; for covers of a question of the base there is nothing to write, because the
  question itself is not ours. Title, name or removal of something of the base is refused with a sentence that says why.
- **Partial documents:** a field or a list item that is not named stays. A list that is named adds and changes by `name`; the items
  named take the places they had among each other, in the order of the document: one item named alone stays where it is. New items stand behind
  the item named before them; named before any existing one, right before the first existing item named; otherwise at the end. Only `remove` deletes. `was` beside `name` renames.
- **Shelves:** `library` may be left out or be the placeholder `00000000-0000-4000-8000-000000000000`: a collection chosen already stays, otherwise the import warns and somebody chooses it on the author's page under "Shelves".
- **Repetition intervals (`spacing`):** what the author suggests to the learners. `first` in minutes (1 to 52,560,000), `growth` from 1 to 1,000,000, both required; `locked`: the learners cannot choose others, left out it stays as it is. `null` takes the suggestion away; without one the app's hold (15 minutes, × 3). A change computes all repetitions anew; no answer is lost.
- **City level (`cityLevel`):** at which depth of the regions one region is drawn as one city in the town view: 1 a region directly in the world, 2 a region inside one of those, and so on (a whole number from 1 to 9). What lies in it are its quarters, what lies above it is land. `null` takes it away; without one the app chooses. Only the picture changes, nothing of the learners.
- **`state`** is what the export wrote. If the content is newer, the import warns and names what changed since; it still can be saved.
- **The same document twice** changes nothing the second time: nothing is written, not even `state`.
- **Export** writes the same documents, readable as a whole, one region with its towers or one tower; export → import changes nothing.
- **Refused as a whole:** an earlier format (`recreatio/knowledge-base` …) with the sentence where it belongs, and the other way round.

**Filters** (`recreatio/orbis-filter`; the order is [ORBIS-FILTERS.md](ORBIS-FILTERS.md), how it is built [FILTERS-DESIGN.md](FILTERS-DESIGN.md)):

```jsonc
{ "format": "recreatio/orbis-filter", "version": 1, "part": "orbis", "collection": "school", "state": 12,
  "filters": [
    { "name": "maths-7", "title": "Mathematics, class 7", "for": "Class 7 of primary school",
      "curriculum": { "name": "pl-2017", "title": "Core curriculum 2017" }, "subject": "maths", "class": 7, "since": 2023,
      "regions": ["algebra"], "towers": ["percent"], "groups": ["fractions/divide"], "questions": ["roots/first-look"],
      "except": { "towers": ["proofs"], "questions": ["percent/tax"] }, "remove": { "groups": ["fractions/halves"] } },
    { "name": "knots", "title": "Knots", "for": "Everybody", "regions": ["knots"] } ],
  "remove": { "filters": ["old"] } }
```

- `curriculum`, `subject` and `class` all three or none; without them it is an extra, and `curriculum: null` makes it one. Curriculum and subject are a name or name and title; one title counts for all filters.
- The lists add; only `remove` inside the filter takes out. Named now, a thing leaves the exceptions, and the other way round. Which groups are there because of single questions is computed at import and appears in no document.
- `slides[].groups` in a tower: the slide is shown if one of these groups is there; without it, to everybody.
- The check says, once per filter with a list: needed towers that are on only in part, what comes along, what waits for a higher class, groups without a question that can be asked, questions that need or test something that is not there, groups without a slide; as information: towers and minutes by region, slides everybody sees, what joined by itself, and what is in no filter.
- A learner's own filters are the same document, without a class (`import/ownFilter.ts`); they go into the choice, not into the world.

**Sounds of slides and questions** (D120):

```jsonc
"slides":    [ { "name": "hall", "text": "…", "audio": "media/clap.mp3" } ],
"questions": [ { "name": "near", "groups": ["hears"], "audio": { "package": "media/near.mp3", "words": "two claps, close together", "needed": true }, "ask": { … } } ]
```

- `audio` is a path in the ZIP, or an object with it. Slides of a tower, an entrance and a bridge take it, told ones too; of a question it stands beside `ask`. At most 50 MB, only sounds. `null` takes it away; a field of it that is not named stays.
- `words`: what is heard, as text, also in several languages. On a slide it can be opened, in a question it stands there only after the answer.
- `needed` (questions only): left out or `true`, the answer needs the sound; `false`, it only accompanies the question.
- Without the file the path is kept and waits: one warning `soundWaits` for each document with all paths. A question that needs its sound is not asked until then. The next ZIP with the file at this path completes it, if the document names the sound again. Warning `onlyByEar`: every own question of a group needs hearing.
- Stored in the pack as `{ package, mime, file, hash, bytes, words }`, in a question `aloud: true` for `needed: false`. The export as a ZIP brings the files along.

**Told slides** (a picture that stays, and sentences that say what happens in it; D108):

```jsonc
"pictures": [ { "name": "fall", "board": { "form": "ways", "items": [ { "id": "drop", "place": "situation", "text": "…" }, … ] } } ],
"slides": [ { "name": "falling", "picture": "fall",            // or right here: { "board": { … } }
  "says": [
    { "text": "We let a stone and a feather fall.", "show": ["drop"] },
    { "text": "So do heavy things fall faster?", "show": ["guess"] },
    { "text": "We take away the air.", "show": ["vacuum"], "back": ["guess"] },
    { "text": "Both arrive at the same moment.", "hide": ["guess"], "highlight": ["both"] },
    { "text": "Without air, everything falls equally fast.", "above": true } ] } ]
```

- `show`, `hide`, `back`, `highlight` and the names (`item`, `item/element`, `l:link`) are those of every board that is built up; what they mean stands once, in the head of `pages/motion/scene/scheme/standing.ts`. What no sentence names comes with the last sentence that shows something.
- `above`: the sentence is lifted into the picture, `true` to the end of the slide, a number (1 to 99) for so many sentences, itself counted. It works without a picture, too.
- `picture` is the name of one of the tower's `pictures` or a board of its own. Structure only, never a position. Slides one after another that name the same picture go on in it: their sentences are one list. A short name means the own picture first, then that of the layer beneath.
- `says` is one value: a document that names it gives all sentences. `says: null` with a `text` makes an ordinary slide of it again. `text` beside `says` is refused, because the words stand only once; `drawing` beside `picture`, too.
- Stored beside `says` is a `text` made from it (`content/says.ts`): the board as it is at the end, then every sentence once. Search, print, the copy for assistants and an older app read that one. The export leaves it out.
- Errors: a name that is not in the picture, something shown without a picture, a picture that does not exist or cannot be drawn. Warnings: something no sentence names, something hidden that was not there, more than 3 things with one sentence, more than 140 characters, more gone than left at the end. Each with the slide, the number of the sentence and its first words.
- If the base changes a picture and a sentence of the layer above names a thing that is gone, the sentence is still said, the thing is passed over, and the next import of that slide says it as an error.

**Stories** (`recreatio/orbis-story`; D112 to D119). They stand beside the towers and belong to regions, towers or groups:

```jsonc
{ "format": "recreatio/orbis-story", "version": 1, "part": "orbis", "collection": "physics", "state": 12,
  "stories": [ { "name": "night-rink", "title": "Night at the rink", "says": "Lena’s puck will not stop.", "minutes": 4,
    "regions": ["newton"], "towers": ["inertia"], "groups": ["inertia/law"],
    "needs": { "towers": ["friction"] }, "introduces": { "groups": ["inertia/law"] }, "start": "rink", "pause": 1,
    "media": [ { "name": "noise", "package": "media/noise.mp3", "title": "The rink at night", "duration": 90 } ],
    "steps": [
      { "name": "rink", "text": "The rink is empty.", "audio": "media/01.mp3", "sync": [ { "t": [0, 1.4], "text": "The rink is empty." } ], "music": "noise" },
      { "name": "ask", "question": "inertia/no-force", "right": "yes", "wrong": "no" },
      { "name": "yes", "text": "**Lena:** Of course!", "next": "stop" },
      { "name": "no", "text": "Nothing rubs out there.", "next": "stop" },
      { "name": "stop", "type": "choice", "options": [ { "name": "wait", "text": "Just wait", "to": null, "add": { "patience": 1 } }, { "name": "rough", "text": "Roughen the ice", "to": "yes" } ] } ],
    "remove": { "steps": ["old"], "media": ["old-noise"] } } ],
  "remove": { "stories": ["old-story"] } }
```

- **Steps:** `show`, `line`, `question`, `choice`, `condition`, `set`, `end`. Without `type` it follows from the fields. Who speaks stands in the text, with a colon (`**Lena:** …`); `speaker`, a line above the words, is there for stories that come from elsewhere.
- **Ways out:** `next` of a slide, a line and `set`; `right`, `wrong`, `partial` of a question, else its `next` (`partial`, left out, goes the way of `wrong`); `to` of an option; `yes`, `no` of a condition. `null` ends the story. Where a **new** step names none, it leads to the next in the list, the last one to the end. Several ways may lead to one step.
- **Conditions** (`when`, one or a list of which all must hold): `{ value, is | atLeast | atMost }`, `{ step, is }`, `{ visited }`, `{ group, atLeast | atMost }` in percent, `{ tower, won }`, `{ any: […] }`, `{ not: […] }`. A value never set counts as 0, false or empty.
- **Questions** are questions of towers, `tower/question`, also of a layer beneath. They are never written in the story. `predict: true`: a guess, no answer is stored. What is chosen in a `choice` is never an answer.
- **Media:** `audio` (one file for each step), `music`, `video`, `image` take the name of an entry of `media` or directly the path in the ZIP. At most 50 MB a file. `piece` plays a stretch of a file, `sync` says which words are spoken when, `syncFile` reads the same from a WebVTT file in the ZIP.
- **A file that is not there** is a warning (`mediaWaits`); the story is saved and silent there. Once stored, a file stays until another one comes with the same path or the medium is removed.
- **Partial documents** as everywhere: a step or medium that is not named stays. A learner's place follows the names of the steps; `was` renames a step and everything that leads there.
- **Errors:** a step, question or medium that does not exist, a result a step cannot have, steps from which the story never ends, a file of the wrong kind, a question that is deleted while a story asks it. **Warnings:** steps nobody reaches, the same question twice on one way, a picture without `alt`, words in `sync` that are not in the text, a story that belongs nowhere, files nobody names.

**One ZIP** (`import/zip.ts`): `world.json`, `regions/<name>.json`, `filters.json`, `stories.json`, `media/…`. Each may be missing and every `*.json` counts wherever it lies; packed as one folder is fine too. All documents are one import. The export on the author's page writes the same, with the pictures of slides and of stories; export → import changes nothing. Where a picture of a slide lies is said by `image.package`. SVG files are cleaned as everywhere in the app.

**Stories of a knowledge base:** a course document (`recreatio.cogita.course`) with `episodes` that play a flow is turned into `orbis-story` by `import/cogitaStory.ts`, alone or in its ZIP. Names, slides, dialogue, ways, choices, conditions, values, media and times come along; a question goes into the tower of the same name, which must be there. What has no counterpart (laboratory, checkpoint of a class) is passed over and named (`storyLeft`).

Checked over the whole stack before anything is saved: circles in prerequisites and in covers, missing targets, groups without an
independent question, incomplete entrances (no slides at all; no entrance), towers without a group, share outside 1 to 100, mistakes that
name no existing wrong answer, losses for a group that is not direct; in a world that everybody reads also a shelf, a base or a reference into something not everybody reads (D70). Each error: place (path in the document), reason, what to do.
