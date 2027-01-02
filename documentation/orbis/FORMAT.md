# Orbis: what an author writes (contract for import and export)

Four documents: the world's data, one region, one tower, and filters (what belongs to a class or a topic). Shares and losses are percent. Names are lower-case letters, digits and `-`,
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

Checked over the whole stack before anything is saved: circles in prerequisites and in covers, missing targets, groups without an
independent question, incomplete entrances (no slides at all; no entrance), towers without a group, share outside 1 to 100, mistakes that
name no existing wrong answer, losses for a group that is not direct; in a world that everybody reads also a shelf, a base or a reference into something not everybody reads (D70). Each error: place (path in the document), reason, what to do.
