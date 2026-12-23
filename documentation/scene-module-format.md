# Scene module — format (2026-12-18, engine and kits 2026-12-20)

A scene is the `world` of an interactive drawing with a few more keys. There is no second engine: elements are the world's
things, connections are things of a `link` kind. Everything is optional and read tolerantly
(`frontend/src/app/pages/motion/scene/model.ts`); old drawings read exactly as before.

**Since 2026-12-20 the engine knows no subject.** What a part is, what flows through it, which equation holds, what changes
in time and at which limit something breaks stands in a **kit** — a JSON document (below, "Engine and kits"). The guide for
authors, with every key and five complete examples, is `templates/cogita/zestawy-AI.md` (MCP `guide-kits`); this file says
how the code reads it.

| Where | Key | Meaning |
| --- | --- | --- |
| kind | `ports` | `[{ "name", "x", "y", "sort", "max" }]` docking points relative to the element; none → the element is one port of sort `port` (default `node`) |
| kind | `box` | `[w, h]` of the default card (an element without `shapes` is drawn as a card with its `text`) |
| kind | `model`, `state`, `states`, `slot`, `fields`, `check`, `caption`, `readouts` | how it behaves and what can lie or be written in it (below) |
| kind | `net` | the short form from 2026-12-18: `{ "type": "source"\|"resistor"\|"lamp"\|"switch"\|"ammeter"\|"voltmeter"\|"wire"\|"currentSource", "value": expr, "r": expr, "a": port, "b": port }` — read as `"model": { "use": type, … }` of the shipped kit `network` |
| kind | `link` | `{ "sort": "wire"\|"pipe"\|"bond"\|"arrow"\|"plus"\|"minus"\|"relation", "pairs": [["pole","pole"]], "corners": true }` — the kind is a connection (`corners`: at right angles, `wires.ts`) |
| kind | `can` | plus `"connect": true` (dock / draw by hand), `"drag": true` (move; in ring/grid/layers: reorder), `"turn": true` (by a quarter) |
| thing | `a`, `b` | ends of a connection: `"id.port"` or `"id"` |
| thing | `text`, `data` | the element's words; words/dates for the rule kernel (`{ "date": "0030-03-25" }`) |
| thing | `x`, `y`, `turn` | an author pin (the layout goes around it), turned by 90/180/270 |
| thing | `tray`, `place`, `accept`, `check`, `fields` | lies in the box of parts / in a place; what is right in it (`marks.ts`) |
| world | `space` | `{ "kind": "free"\|"ring"\|"grid"\|"strip"\|"levels"\|"layers"\|"tree"\|"radial"\|"flow", "box": [x,y,w,h], … }` — rest goes to `scene/layout.ts` |
| world | `kits`, `extend` | `["electronics", "@lab/kit", {…}]` — the kits of the scene; a small change to one of their kinds |
| world | `parts`, `scopes`, `time`, `marks`, `wanted`, `order` | box of parts, curves over time, the clock, when right and wrong are shown, the connections and the order there should be |
| world | `kernel` | the short form from 2026-12-18 (still read): `{ "type": "network", "units": {…}, "labels": {…} }` = the kit `network`, or `{ "type": "rules", "transitions": […], "transforms": […], "states": { "name": { "label", "tone" } } }` |
| world | `look` | `flow`, `color` (`scheme`, `legend`), `width` (`from`, `to`), `number` (`unit`, `digits`) — each `{ "value": expr, "min", "max", "on": "links"\|"elements"\|"all"\|[kinds] }` |
| world | `callouts` | `[{ "id", "to", "at": [x,y], "text", "blank": true, "show": expr }]` — leader lines; blank = a slot for a card |
| world | `cards` | `[{ "id", "text" }]` cards the learner puts on blank callouts |
| world | `history` | `[{ "value": expr, "label", "unit" }]` small graphs under the drawing |
| world | `steps` | `[{ "show": [ids], "hide": [ids], "highlight": [ids], "focus": id\|[ids], "zoom", "say", "do": {…}, "pace": 0.2, "run": true, "compare": { "a": { "label", "set": {…} }, "b": {…} } }]` — `do`: what the teacher does in this step (`deeds.ts`), `pace`: slow motion or faster, `run`: time goes on or stands |
| world | `allow.connect` | `false`: no new connections in this puzzle |
| drawing | `at` | the step to start at (a show step: `{ "graphic": "@x", "set": { "at": 2 } }`) |

The engine writes `through`, `across` (drop a→b), `reading` (meters), `level`, `power`, `damaged`, `filled`, `placed` and
`state` (`short`, `open`, `floating`, or a word of the kit) into every thing, and the scene's overall `state` and `nright`,
`nwrong`, `nopen`, `nchecks` into the drawing — readable in expressions, rules, goals and the look (`SCENE_NAMES` in
`model.ts`). Steps follow the presentation's position (`step`, fluid camera) or get ◀ ▶ under the drawing. States show as
line style/colour plus one word at the top, or as pills.

## Engine and kits (2026-12-20)

A drawing with `world.kits` is read in three moves; after the first nobody knows where a kind came from:

1. **Put together.** `kitRefs.ts` replaces a name `"@ref"` by the kit document of the base or page (so a card, a slide, a class
   or a contest carries its kits with it); `kits.ts` merges the scene's own words, the kits in their order and their
   `extend` into one world. The shipped kits are the JSON documents `scene/kits/*.json` — `electronics`, `heat`, `solutions`,
   `concepts`, `board`, `network`, `sermon` (2026-12-23); they use the same keys as an own kit, stand in MCP as `kit-<name>` and can be read and
   copied in the app (base → graphics → kits, `cogita/KitsList.tsx`).
2. **Read.** `unitModel.ts` (domains, models, states, slots, fields, parts, scopes, time) and `model.ts`; `curves.ts` makes
   data tables and formulas into functions of the expression language.
3. **Run.** `unit.ts` builds ONE system of equations from all parts and connections — one balance per joint and domain, the
   equations of the kits, every `state` as an unknown of the end of the time step — and `solve.ts` (damped Newton, `linear.ts`
   underneath) solves it. Still scenes are solved once per change; with time the step is implicit and gets smaller by
   itself where something jumps. `rules.ts` creates, changes and removes whole parts between two steps, `actions.ts` pours
   and replaces, `measure.ts` looks back over time (`period`, `max`, `happened` …), `marks.ts` says right / wrong / not yet per
   element.

The only law in code is the balance at a joint. Everything else — Ohm's law, the diode curve, the charge of a capacitor,
cooling, the pH, "plus nine months" — is a line in a kit.

| Kit key | Read by |
| --- | --- |
| `domains`, `constants`, `functions`, `curves`, `models`, `states`, `units`, `labels`, `look`, `time`, `parts` | `unitModel.ts`, `curves.ts` |
| `kinds[]`: `ports`, `props`, `let`, `state`, `model`, `states`, `readouts`, `slot`, `fields`, `check`, `link`, `can`, `caption`, `shapes` | `model.ts`, `unitModel.ts`, `liveModel.ts` |
| `extend[]` | `kits.ts` |
| `actions[]` | `actions.ts` |
| `rules`: `transitions`, `transforms` | `rules.ts` |
| `sources[]` | people, and `kitCheck.ts` (a kit with curves or constants and no source is warned) |

**Where kits stand in an import:** the top-level list `"kits"` of `recreatio.cogita.course` (document kind `kit`, lasting names,
`remove`) and of a page. **Limits** are constants in `unitModel.ts`; what does not fit falls away and is reported.

**What an answer stores:** what the learner did (parts, connections, places, words, values, actions with their time), never
computed values. Grading, the explanation and a finding run the scene again from its beginning.

**Checks before an import:** `kitCheck.ts` (unknown names, as many equations as unknowns, two things with one name, reserved
names), `sceneCheck.ts` (geometry, networks at every step), `trial.ts` (the scene run for N seconds: values, events, solver
problems, marks, whether `solved` reaches the goal and the untouched scene does not). `clock.ts` limits the time of one check
and names the scenes it could not try. MCP: `check_drawing` with `run`, `check_import` with `run` (MCP.md).

### Decisions of the design note

| Question | Answer |
| --- | --- |
| May the network be non-linear and depend on time? | Yes, by the kit: any equation, data tables, `state` with a `rate` |
| May rules have time? | Yes, by the kit: `state`, `states` with `for`, `rules` at every step |
| Which kernels are built in? | None. `kernel` and `net` are short forms of the kit `network` and of rules in the world |
| Free arrows, automatic layout, the scene as an entry, one canvas (Prezi) | Open — with the owner. As built: a connection always joins two ports (free lines only as shapes of the drawing); layouts by `space`, pins win; a scene is a graphic, not an entry; one canvas = one scene with camera steps |

## The workbench, the goal in lines, the text kit (2026-12-21)

A task that is built or connected, or has a goal, stands on the **workbench** (`pages/motion/bench`, frame `bench/ui/Workbench.tsx`):
in a worksheet on the one bench of the worksheet (`cogita/worksheet/bench/WorksheetBench.tsx`), anywhere else (a review, a story, a
contest, a class) the question IS the bench with this one task (`cogita/LabQuestionBench.tsx`), full screen at once. Only inside a module
of a page (a presentation, slides, a widget) and where an answer is shown again it stands in its place: live when it has room, else a
calm picture with Enter (`ui/stage/PlaceModule.tsx`). The scene lies there as an object ("The scene on the bench" below); without a
bench (slide, explanation) nothing changes.

| Where | Key | Meaning |
| --- | --- | --- |
| `world` | `"bench": "name"` | which bench: lab questions of one worksheet with one name (and the same texts) are ONE object on its bench — what the learner built goes on from question to question; without a name only the same scene (the same things) is one object |
| task of a worksheet | `"fresh": true` | the bench is emptied once when the learner comes to this task (so is it for `"alone": true`); its objects start as written |
| `sceneTask` | `"goal": [{ "when", "label" }]` | lines joined by "and"; a plain text is cut at its `&&` (`goal.ts`). Graded as before: one condition over a fresh run |
| kit | `version`, `basedOn: { kit, version }`, `about` (kit and kind) | the lineage (`kitDiff.ts`) and the card of a part (`PartCard.tsx`) |
| `world` | `"lang"` | the language its kit speaks; else the course's, else the app's (`contentLang.ts`) |

**Bench state** (`cogita/benchStore.tsx`, version 2): one state per bench — `{ v: 2, sign, at, objects: { <id>: snapshot }, groups,
done }`; a worksheet's bench under its scope as `~bench`, a lab question alone on its named bench. Taken over only when the sign fits
(the bench's objects and what they are made of; for one question `benchOf`: the name, or the things, for a text lab also its texts). At
once on the device (`sc-bench2:…`); some seconds after the last change as a place `bench:v2|…` among the learner's positions (`learn.ts`),
sealed and merged like them — the younger stamp counts, a waiting state never overwrites one built elsewhere meanwhile; sent at once when
one answers or leaves. A state of version 1 is read once as that object (nothing migrated, nothing lost). Over `BENCH_MAX` it stays on the
device; shown to a class or in the editor it stays in the window. After the deliverable `LabAfter.tsx` lays the learner's bench over
`solved`; the workshop („Pracownia”, `worksheet/bench/WorkshopBench.tsx`) is the scene of the last lab task without its task — no
`allow`, `offer`, `steps`, the kit's whole box, no goal, nothing graded — on a bench of its own (`<scope>|free`) that opens as a place of
its own; ‹ leads back.

**The others' benches** (worksheet `"compare": true`; `benchShare.ts`, `BenchOthers.tsx`, `OfferedBenches.tsx`): a learner offers a state →
a report without a name, sealed for the intake of the base's area → the author ticks it in *To do* → one document `benchshow` per
worksheet in the base (at most 12 states, 400 kB, never exported). Taking back sends the random token once more; the state goes when
somebody who writes next opens *To do*. The service sees sealed bytes of the kind it already knew.

**The computed scene runs in a worker** (`solver.worker.ts`, `solverClient.ts`, `solverEngine.ts`): the page keeps the state it draws, the
worker computes ahead; what the learner does is replayed at its simulated time, so both give the same values
(`app-scene-solver-check`). No worker (an old browser, the check on the service): the page computes as before.

**Words beside parts** (`wordLayout.ts`): laid out for the picture as it is shown now, at every zoom — 12 px at least, never on a part,
a line or each other; what finds no room steps back by rank (the chosen part and states last).

**By keyboard:** Tab goes through the parts (fixed connections are skipped), Enter chooses, arrows move, Del removes. A tile of the box
taken with Enter gives the keyboard to the first place that takes it, else to the scene (Enter lays it at a free spot). In the mode
"Connect" Enter opens the terminals of a part, arrows go between them, Enter takes one.

**A text as the object** — `"kind": "text"` in a kit, `"texts"` in the world; all keys with an example in `guide-kits` §11.

| File (`motion/text/`) | Does |
| --- | --- |
| `textModel.ts` | reads kit and world; places, ranges, segment addresses ↔ words |
| `textRun.ts` | the learner's state (segments, links, structures, layers, notes) with undo; the rule layers; the names and functions for goals and `take` |
| `textCheck.ts` | what is wrong with a text kit or a scene with texts |
| `textSources.ts` + `cogita/readTexts.ts`, `TextSources.tsx` | verses of the Library, fetched before the lab opens and kept for the page |
| `TextLab.tsx`, `TextStructure.tsx`, `textWords.ts`, `text.css` | the screen |

A word is what `library/words.ts` says (versioned; stored with a source text per block as offsets; the same rule in C#:
`AiAccess.Words.cs`, both checked against `scripts/fixtures/words-vectors.json`). Indices count from 1 per block and stay when another
block is corrected. A text lab has no clock and draws no SVG; everything else — `Program`, `solved`, `do` of a step, the explanation — is
the scene's own.

**A dictionary of forms:** `"forms": { "headword": ["form", …] }` in the kit or the world (first), read into one map form → headword; the rule
layers and `shared` compare by it unless a layer says `"by": "form"`; `words()` gives `lemma`. Comparing goes through `TextRun.keysOf` only.

**The texts for a check:** the import in the browser reads them from the open libraries (`readTextsOf`), then plans again (`textsHeld`);
on the service `AiMcp.LabTexts.cs` finds the texts a document names, takes the blocks of their places out of the collections of this
access and hands them to the script as `labTexts` (`cogita/labTexts.ts` makes verses of them with the same code). What cannot be read is
named with its reason (`cogitaScene.textsAway`), the solution is then not judged.

## Zoom levels, pictures, ways, the host (2026-12-23)

Made for boards (the sermon board „Tafla", `scriptorium/sermons/board/boardScene.ts`) but generic; every key is optional and a scene
without them draws as before. Read in `scene/sceneLook.ts`, drawn in `draw.ts`/`scene.css`, run in `LiveDrawing.tsx`.

**A kind's look** (`kinds[].look`, scene kinds): `shape` `card|pill|note|ghost|quote|island|core|story`, `tone`
`plain|accent|info|ok|warn|danger|muted`, `icon` (one sign, drawn big where a card has no words), `em` `[w, h]` (the size in
text heights), `words` (its text size against the usual), `appear` `far|middle|near` (drawn only from that level on). For
connections: `line` `solid|dashed|dotted`, `quiet: true` (thin, pale), `hidden: true` (kept for the layout, never drawn). The connection's kit `icon` stands in a disc in its middle (not at `far`).

**Pictures:** a kind with `"picture": { "fit": "cover"|"contain", "opacity": 0.25 }` draws an image thing; the thing gives `src`
(as an image of a drawing: `/…`, `https://…`, `page-image:…`, `blob:` or an image data URL; anything else draws nothing), and may override `fit`/`opacity`. `"background": true`
on such a thing makes it the faded background of the whole scene (out of the layout, under everything).

**Thing keys:** `levels: { far, middle, near }` — its words at each zoom level (`""` = no words there, the icon stands instead; a
missing `near` falls back to `middle`, any other missing level to `text`); `sub` — a small second line (hidden at `far`); `appear` — as on the
kind, for this thing; `tone` — one of the tones above. `data.home`: the id of the thing it stands beside — the layout treats it as an unseen
connection (the rings of a radial board) without spending one of the world's things.

**Zoom levels:** `world.zoom: { "middle": 1.6, "near": 3.2, "words": 0.5 }`. `words` makes all words of the scene smaller at the whole
view (a scene made to be zoomed into). `middle`/`near` are the zoom from which that level shows, counted **as on a screen where the
whole drawing is 330 px wide**: the app multiplies the camera zoom by the shown width / 330, so a desktop reaches the middle words
sooner than a phone and the words are always about the same size on the screen when they change. The check
(`scene.text.small`) measures the words of such a scene at the `near` level. The svg carries `data-level`; things whose level has not
come yet get `is-away`.

**Ways:** `world.ways: [{ "id", "name", "points": [thing ids, in order, repeats allowed], "labels": { id: "6:23" }, "says": { id: "…" },
"faded": [ids], "half": [ids], "on": true, "zoom": 3.2 }]` — a line through the things (Catmull-Rom, under them) with numbered stations
(over them). Two ways shown at once are compared: A solid in the accent, B dashed in the warning colour, stations at opposite
corners. With one way shown, `faded` things (not on it, e.g. not spoken) fade and `half` ones are half strong. A way **played** is a
sequence of steps — one per station, the camera on it at the way's `zoom` (same 330 px rule), the step's words its `says`, else its
label; the stations become buttons. Unknown ids are `scene.step.unknown` at `world.ways[i].points`.

`world.roam: true` lets the reader zoom and pan a locked scene (pinch, Ctrl+wheel, double tap, drag on the empty) like a bench.

**The host of a `LiveDrawing`** (all optional): `roam` (as `world.roam`), `ways` (ids shown; `null` = those with `on`), `play`
(a way played as the steps, `null` = the scene's own steps), `step` + `onStep(i)` (the step from outside — controlled when `step` is
given), `onThing(id | null)` (a tap on a thing / on the empty), `onPin(id, {x, y})` (a thing dragged or moved by arrows in an
unlocked scene with `allow.drag` — the host stores the place as the thing's `x`/`y`, which pins it), `onStation(way, index)`,
`tones` (`{ thingId: "hi"|"dim"|"half"|"ghost"|"note"|"chosen"|… }` → class `is-tone-<word>` on the thing), `bare` (no step panel).

**The kit `sermon`:** kinds `core` (the centre, `data.role: "centre"`), `group` (an island), `thought`, `quote`, `example`, `question`,
`application`, `unsaid`, `note` (from `middle` on), `block`, `picture`; links `returns`, `leads`, `contrasts`, `answers`,
`illustrates` and the hidden `in` (kept for own boards; the generated board uses `data.home` instead). Space `radial`. Calm in
light and dark mode. A generated board holds at most 120 things (the world's limit): first the cards, then the connections between
kept cards; its words go down to 0.03 so that about a hundred points still fit.

**A scene by reference:** wherever a drawing is read on a page module `animation`, a slide graphic or a Cogita slide, the value
`{ "scene": { "sermon": "@key" } }` (or `"structure": "@key"`) draws the board of that sermon / structure from the Scriptorium
instead of an own drawing — the same board as in the app, built from the sermon when it is shown. Keys: `library` (the Scriptorium's
area id; default the page's library), `ways` (up to two way ids to show: `plan`, `d1`, `d2` … the deliveries in order of time,
`article`, `own_<id>`), `play` (a way played as steps), `notes` (`"none"` default, `"open"`, `"all"` — public notes only; private notes are shown to the author in the Scriptorium, never through a reference). Read in
`scriptorium/sermons/board/sceneRef.ts`; a reader whose library cannot be opened sees a short message instead, a missing key „missing"; the Scriptorium's own views may give the
open library through the `SceneRefLook` context instead. Ids of board things:
`core`, `grp_<group>`, the point id (sanitised), `note:<id>`; `BoardScene.thingOf`/`pointOf` map both ways.

## The scene on the bench (2026-12-22/23)

A scene can lie on the new workbench as one **object** among others (`pages/motion/bench/objects/sceneObject.ts`). Its engine stays as
it is (`Program`, `World`, `Workshop`); the object only says, in the words of the bench (`bench/benchTypes.ts`), what can be done with
it. It lies on the bench of a worksheet (`cogita/worksheet/bench/WorksheetBench.tsx` on the frame `bench/ui/Workbench.tsx` and
`bench/useBench.ts`), on the bench a lab question is anywhere else (`cogita/LabQuestionBench.tsx`, one object, one task), and is tried
by the import dialog (`cogita/kitReview.ts`). All kit keys with examples: `guide-kits` part 13.

| What | The scene |
| --- | --- |
| steps it performs | `insert` (a thing of the stock at a place; into a full place it swaps, one undo; a free point only for kinds the kit lets lie freely) · `connect` · `set` (`a.R`, `a.rot`; a value the box offers snaps to the nearest, the same value is done) · `move` (`"as"`: a kit action) · `remove` (back into the box) · `renew` · `run` · `mark` (a part into a group, with fields; a mark it has never moves) · `write` · `find` (`find("1")` is every place; `it.kind == a.kind`) · `show` · `check` |
| options of a touched part | the kind's `options` in its kit; else derived by `fromCan` of `bench-scene`: `bench-scene#value.<kind>.<prop>` per editable value (a value from the box first), `bench-scene#turn`, every kit action `<kit>#<action>`, `bench-base#noteOn`, `bench-scene#renew` (damageable), `bench-scene#toBox` (parts), `bench-base#remove` (links) — in the kit's order, never by use |
| properties | readouts, values and the state in the kit's words; a part is named by its own words, else its place, else kind and number; values with k/M above 1000 |
| snapshot | the `WorldShot` plus the parts' groups (`{ part, group }`), notes and cards on blank callouts; an old `{ sign, shot }` loads; what today's kit cannot show is kept and written back; a stored `things: []` stays empty |
| view | `LiveDrawing` in object mode (`object` given): the canvas only — no box, inspector, tools or bar; every tap goes to the bench (an empty hand selects, a drag is one change, a wire whose end is out of view is followed) |
| zoom | three levels: 0 the whole scene, 1 the area around the chosen part, 2 the part with its values beside it; a scene opens at `zoomStart: 0` (a text at 1); Ctrl+wheel and two fingers zoom freely without snapping |
| layers | `view.layers` may name `readouts`, `scopes` and measurements `<part>.<key>` (`led1.r0`); drawn over the canvas in a band of at most 38 % of its height |
| colours | group rings and letters in the bench's colours (`v1`–`v8`), the same as on a text |
| where to lay | `insertPlaces(stock)`: blank callouts, free places that take the part (else the full ones), one free point for a free thing |

**The value tool is a template**: `bench-scene`'s `value` (`"for": ["edit", "box"]`) becomes one tool per kind and editable value, with
`{kind}`, `{prop}`, `{label}`, `{unit}`, `{series}`, `{min}`, `{max}` put in; `"series": {"E12": [1, 1.2, …, 8.2]}` steps through
every decade. Own tools for a scene (`"on": ["resistor"]`) stand in a `tools` kit like any other.

**The goal language over the bench**: a scene task may have `targets` whose places are parts (`{ "part": "r1" }`), constraints by name
(`"check": { "use": … }`), goal lines with `id, about, when, close, closePoints, level, points, live, say` and `samples` — matched by what
the groups cover (`bench/verdict.ts`, `bench/places.ts`), never by names. A task whose lines all read the bench also needs one line over
the scene itself, else the import says "The task has nothing to check". The bench hears a running scene at most every 100 ms.

## Example (a lamp circuit, page module "animation" or a slide graphic)

```json
{
  "size": [360, 260], "elements": [{ "type": "world" }],
  "vars": [{ "name": "U", "value": 6, "min": 0, "max": 12, "step": 0.5, "unit": "V" }],
  "controls": [{ "type": "slider", "var": "U" }],
  "world": {
    "kinds": [
      { "name": "bateria", "label": "Battery", "box": [80, 30], "can": { "connect": true },
        "ports": [{ "name": "minus", "x": -40, "y": 0, "sort": "pole" }, { "name": "plus", "x": 40, "y": 0, "sort": "pole" }],
        "net": { "type": "source", "value": "U", "a": "minus", "b": "plus" } },
      { "name": "lampa", "label": "Lamp", "box": [80, 30], "can": { "connect": true },
        "props": [{ "name": "R", "value": 4 }],
        "ports": [{ "name": "a", "x": -40, "y": 0, "sort": "pole" }, { "name": "b", "x": 40, "y": 0, "sort": "pole" }],
        "net": { "type": "lamp", "value": "R" } },
      { "name": "przewod", "label": "Wire", "link": { "sort": "wire", "pairs": [["pole", "pole"]] }, "can": { "connect": true, "remove": true } }
    ],
    "things": [
      { "id": "bat", "kind": "bateria", "x": 90, "y": 60 },
      { "id": "lamp", "kind": "lampa", "x": 270, "y": 200 },
      { "id": "w1", "kind": "przewod", "a": "bat.plus", "b": "lamp.a" }
    ],
    "kernel": { "type": "network", "units": { "through": "A", "across": "V" } },
    "look": { "flow": { "value": "through" }, "number": { "value": "abs(through)", "unit": "A", "on": ["lampa"] } },
    "callouts": [{ "id": "c1", "to": "lamp", "blank": true }],
    "cards": [{ "id": "k1", "text": "Lamp" }],
    "steps": [{ "say": "Close the circuit." }, { "focus": "lamp", "zoom": 2, "highlight": ["lamp"], "say": "Current flows." }]
  },
  "rules": [{ "when": "lamp.through > 0.1", "goal": true, "say": "It lights." }]
}
```

The learner draws the missing wire `lamp.b → bat.minus` (drag between the two points, or tap both); the engine
recomputes and the goal is reached. Grading for question tasks reads `scene/task.ts` (`sceneState`, `diffShots`).

## Tasks (question form `interactive`, 2026-12-18)

A task on a scene is graded by the STATE of the scene — never by pixels — so every correct solution counts. It is one
optional key of the question, `sceneTask` (additive; without it the question is graded as before). The question's group
is the group of the evidence as for every question. Code: `frontend/src/app/cogita/sceneTask.ts`; the explanation:
`sceneExplain.ts` + `SceneExplainView.tsx`. Fixtures with all of this: `frontend/scripts/fixtures/scenes/*.json`;
check: `scripts/app-scene-tasks-check.mjs`.

The answer carries `given.scene = { tapped, cards }` next to `vars` and `world` (built wires with ends, element order);
grading replays `world` through the world's rules, then reads `scene/task.ts` (`sceneState`).

| `kind` | The learner | Keys | Right when |
| --- | --- | --- | --- |
| `point` | taps a part | `"answer": "nukleoid"` (or a list: any of them) | the tapped id is in `answer` |
| `error` | taps the wrong part | `"answer": "w3"` (or a list) | same grader, same keys |
| `label` | puts name cards on blank callouts | `"cards": { "c_sciana": "k_sciana", "c_x": ["k_a", "k_b"] }` callout id → card id (or any of several) | every listed callout has an accepted card (share = right/all) |
| `order` | puts elements in order (drag in ring, layers, grid) | `"order": [ids]`, `"orders": [[ids]]` more accepted orders, `"cyclic": true` (a ring: any rotation), `"of": [ids]` (only these count) | the elements named by `of` stand in an accepted order |
| `build` (2026-12-20) | adds parts, places, connects, writes, sets values, pours | `"goal": expr` and/or the conditions on the elements (`accept`, `check`, `fields`, `wanted`, `order` of the scene); `"run": seconds`, `"after": seconds` | a fresh run of `run` seconds ends with the goal true and every condition right; looks back over time count from `after` |
| `connect` | draws or removes connections | `"goal": expr` over kernel values (any correct circuit passes), and/or `"edges": [{ "a", "b", "sort", "sign", "kind" }]` | the goal holds after the kernel ran, and/or the connections the learner ADDED equal `edges` (wires have no direction; `sort`, `sign` only when given) |

Every kind accepts `"solved": { "connect": [{ "kind", "a", "b" }], "remove": [ids] }` (how the author's solution is built, for
the explanation and the check; `connect` with `edges` that have a `kind` needs none; for `build` also `add`, `put`, `write`, `set`,
`order`, `act` — the words of `deeds.ts`) and `"explain": "@name"` (a named
scene of `graphics` for the explanation; it must hold the same element ids as the question's scene).

Examples (full questions in the fixtures):

```json
{ "form": "interactive", "group": "komorka-wskaz", "prompt": "Stuknij nukleoid.", "drawing": { "…": "scene with part things" },
  "sceneTask": { "kind": "point", "answer": "nukleoid" } }

{ "sceneTask": { "kind": "error", "answer": ["w3", "w4"] } }

{ "sceneTask": { "kind": "label", "cards": { "c_nukleoid": "k_nukleoid", "c_wicz": "k_wicz" } } }

{ "sceneTask": { "kind": "order", "order": ["rubp", "pga", "bpg", "g3p", "ru5p"], "cyclic": true } }

{ "sceneTask": { "kind": "connect",
    "goal": "abs(abs(a1.reading) - abs(r2.through)) < 0.0001 && abs(r2.through) > 0.05",
    "solved": { "remove": ["w4"], "connect": [{ "kind": "przewod", "a": "r2.b", "b": "a1.a" }, { "kind": "przewod", "a": "a1.b", "b": "bat.minus" }] } } }

{ "sceneTask": { "kind": "connect", "edges": [{ "a": "a", "b": "b", "sort": "plus", "kind": "plus" }, { "a": "b", "b": "c", "sort": "minus", "kind": "minus" }] } }
```

For an `order` task the scrambled start is the order of the things in the scene; give the elements `can: { "drag": true }`
and `data: { "role": "station" }` in a ring. For `connect` goals write `abs(…)` where an ammeter may be turned round.

### The scene in the explanation

After the answer the same scene shows the solution state (the kernel runs, the dots flow). Where the learner built,
connected, ordered or labelled something, their version and the correct one stand side by side (stacked under 480 px),
with what differs highlighted: `point`/`error` the tapped and the right part, `label` the parts with a wrong card,
`order` the elements out of place, `connect` `diffShots(mine, solution)`. A correct answer that differs from the author's
(another correct circuit) is shown beside the author's; the same one shows once.

### A question points to a named scene

`"drawing": "@name"` (or `{ "graphic": "@name", "add", "change", "hide", "set" }`, as on a slide) in a question of any form uses the
base graphic `name` (`graphics`) — one scene for a slide, a question and the explanation. Resolved when the card is built
(`GenWorld.graphic`, `CogitaLibrary.namedGraphic`), graded with the resolved drawing, and in the import check first among the
imported document's own graphics, then the library's; an unknown name is warned ("Nie ma grafiki o nazwie …") and gives no card.
A self-contained drawing (object or JSON text) is never touched. Limits: the card carries the resolved drawing, so editing the
graphic later changes the card's fingerprint; questions built outside the library (FlowPlayer's `questionCard(e,'flow')`) and the
picture check of non-interactive forms (`questionDrawingCheck`) do not resolve names yet.
