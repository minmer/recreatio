# The guide: what a good world is

*Guide `guide-good-world` for every AI agent that builds or improves a knowledge world in Recreatio/Cogita. State: 20 December 2026. Read it before building or improving a world; the format guides give the exact syntax. The numbers I2 … I12 in the text name app features — the key is at the end.*

> **The model in four sentences (the owner, 20 December 2026).** **Towers** are where knowledge is tested: a small piece of knowledge, conquered by answering, kept by reviews — testing and repetition happen there and nowhere else. **Paths** between the towers are the reference work: one good teacher explains to one person in small portions, on one way, and stops when the thing is explained. **Stories** are the level above: they run through several towers, state what they need and what they introduce like a tower does, take any form (told, heard, watched, played), and may ask or not ask on the way; after a story the app always offers the same three ways to check. **There are no question paths** (`paths`, the signpost "?") any more.
>
> *What changed on 20 December 2026:* no required opening with a choice of road and no closing block on a path (1.6; `path.noOpening` and `path.longClosing` are gone, `path.roads` and `path.repeatsAtEnd` are new); `needs` and `introduces` on every episode and the three ways after a story (1.7a, `guide-stories`); question paths removed (1.8).

## 1.0 How to use this guide

- **Precedence.** The owner's explicit instructions come first, then this guide; the format guides (`knowledge-base`, `guide-stories`, `guide-world-map`, `guide-schemes`, `guide-visuals`, `guide-generators`, `guide-parts`) give the exact syntax; `guide-layers` says how episodes, worksheets and class sessions sit on top of a world and how to migrate one.
- **Ask before you plan** (1.0a). No plan, no tower and no file before the owner has answered.
- **Read before you build:** `get_import_format` for every format you use, `get_knowledge_setup` (including `settings.audience`), `get_feedback`, one imported world, and the library sources. Use a feature only if a format describes it as live; never invent syntax.
- **Data, not settings.** Never write coordinates, colours or heights into an import. The app computes them.

## 1.0a Ask the owner first

No world can be good without knowing for whom it is built and in what situation the learner comes. Before planning, ask the owner **in one short message, in his language**, and do not start before you have the answers. If he says "decide yourself", state your assumptions in the same message and go on with them.

1. **Who is the learner?** Age, level, learning by choice or because he must. (The main question.)
2. **What does he bring?** First contact, or does he already know the material (has read the book, attended the lessons) and needs order and revision?
3. **Does he have the source at hand** (the book, the textbook, the Bible), or must the world replace it?
4. **Alone, in a class with a teacher, or both?** (Decides whether teaching paths are built at all, 1.7.)
5. **What is it for?** Which exam or competition (when, stages, past papers), a school test, formation? What must he be able to do afterwards?
6. *(Optional)* **A deadline?** The default is knowledge that stays for good; a deadline changes order and tags, never quality.
7. **Which edition, translation or commentary is authoritative,** and may it be quoted?
8. **Scope:** what must be covered completely, what is only background?
9. **Level of detail:** what must be known exactly (dates, numbers, quotations, formulas), and what must be understood?
10. **What is one tower in this material** (a thought, a scene, a lesson), and in which orders should the learner be able to walk it (the order of the source, persons, topics — 1.2a)?
11. **Anything that deserves special attention?**
12. **Which stories** should run through the world, in which form (told, a podcast, a film, a game), and who may start them without knowing anything yet (1.7a)?
13. **Anything else** the owner wants to add or ask?

Do **not** ask what happens after a mistake, how a path opens or how it ends: that is fixed for every world (1.6).

**Store the answers.** They go into your builder's notes and into the world itself: the base setting `settings.audience` (a free text, at most 4,000 characters; Settings → „Dla kogo i w jakiej sytuacji”, or `"audience"` in the course's `settings`). `get_knowledge_setup` returns it, so an agent who improves the world later finds it first.

## 1.1 What a good world does

A good world brings a learner **as fast as possible, but safely,** to knowledge that they did not have before: it reacts to what they answered, explains exactly what is missing, and moves on quickly once they understand. Above everything else, **a world is many-dimensional, not a text** (1.2a). Eight principles follow:

1. **Every tower is one step forward, of roughly equal size.** It is neither a trivial definition nor several new ideas at once.
2. **One path leads to one tower, always.** A path may also end at an outer fork that leads to several towers. A path never runs through several towers.
3. **One way, and it is short.** A path offers one way, in small portions. Help, other explanation forms and depth sit beside it and appear only when they are needed (1.6).
4. **Errors steer the way.** Every wrong answer leads to an explanation written for it; every frequent error has its own (1.6).
5. **Nothing is copied.** Each fact, question and explanation exists once and is linked wherever it is needed.
6. **The computer grades every question.** There is no self-assessment.
7. **The map stays readable.** Every slide and question belongs to a tower (except the class questions of a lesson, 1.7), prerequisites are direct, and names are short.
8. **The towers are shared; the paths are not.** A learner alone and a class with its teacher conquer the same towers, but they walk different paths, which are never mixed (1.7).

## 1.2 Building blocks

| Block | In the base | On the map | Purpose |
|---|---|---|---|
| World | one knowledge base with its own schema and `handle` | the whole map | one field that keeps growing |
| Area (Dziedzina) | kind with `"structure": "up"` hierarchy | colour, not a border | orientation, placement by area |
| Tag | hierarchical label on towers (see 1.8) | filter, slice of the map | competition, stage, thread |
| Path for | `"use"` at the top of a path (flow): `"self"` for self-study paths, `"lesson"` for teaching paths (1.7) | the line exists only in its mode | the two kinds of paths |
| Tower (Temat nauki) | one entry | pillar | one step; the only place where knowledge is tested and repeated; conquered in one run |
| Block (rare) | field with `"part": "up"` | disc with towers on it | a large topic made of parts |
| Question | kind `question`, `about` = tower | dot on the line | tests the tower; the card belongs to the question |
| Variant group | `"group": "<name>"` on questions of one step | nothing | variants of one step count as one unit (1.3) |
| Class question | kind `question`, `"use": "lesson"`, **no** `about` | dot on a teaching line | a vote or prediction in a lesson; never in a tower, never counted |
| Slide | slide kind; "wyjaśnia" = tower (empty for a road slide) | dot on the line | explains |
| Unit (Jednostka) | one per path, "Wymaga" = ticket | start and ticket of the line | what must be known before the path |
| Path (flow) | `flow` with `unit` | line | the explanation that leads to one tower — the world's reference work |
| Outer fork | `choice` whose branches lead to different towers | interchange node | choosing a direction |
| Deepening | `detour` to another path, also into another world (`@@handle:`) | loop at the line | "Do you want to know more?" |
| Placement | `explore` | one step | finds what the learner already knows |
| Episode (a story) | `episodes`: `needs`, `introduces`; a flow, segments or one file with markers; `media` | its route through the towers; listed in their panels | the level above the paths: a story, podcast, film or played story through several towers (1.7a) |
| Worksheet | `worksheets`: shared data, phases, tasks with steps | not a place; listed in the towers' panels | a printable task sheet, also played in the app (1.7a) |
| Class session | `classSessions`: items in order | nothing | what a presenter shows in a lesson (1.7a) |
| Context-bound variant | question with `"scope": "narrative"`, `"worksheet"` or `"class"` and `"owner"`, in a group with a base member | nothing | the story's concrete case; counts for the group, asked only in its owner (1.7a) |

Two links hold a world together:
- **"Wymaga"** (`"prerequisite": "up"`) holds only **direct** prerequisites and must have no cycles. It decides order, tower height, the discs under locked towers and tickets.
- **`about` / "wyjaśnia"** decides where a step stands on the map. Link every slide and every question to its tower.

## 1.2a A world is many-dimensional, not a text

**This is the most important property of a world.** A text has one order; a world splits the material into towers (one step each) and offers **several ways through the same towers**, even when the source is linear.

**Why it matters most in a large world:** the learner takes the shortest way from the knowledge he already has instead of walking from the beginning. Implied knowledge and placement (1.8) serve the same end: what he already knows is credited, and he starts where his knowledge ends.

Build at least these dimensions over one set of towers:

1. **The order of the source, at several levels of detail.** Get to know the parts one after the other — first an overview, then the scenes, then the details of a scene, and so on. A world may have one, two, three or more levels of detail; the learner goes as deep as they want.
   - An **overview tower** that several scene towers build on ("Wymaga" points from the scenes to the overview).
   - **Blocks** (`"part": "up"`) when a large part has its own parts.
   - **Deeper paths** through `detour` (`optional: true`) for the details — the ladder of paths in 1.6.
2. **Threads across the order.** Get to know several scenes by following one line through them:
   - **a main character** ("Achilles from the quarrel to Priam's tent", "Peter in the Gospels") — a story (`episodes`, 1.7a) through the scenes where the person acts, and a tag for the person;
   - **a topic** that jumps through the source ("Rage in the Iliad") — a story or a tag, and **joining towers** that compare scenes ("Wymaga" names two scenes that do not build on each other).
3. **Bridges** to other books and worlds (1.6) — the same scene seen from another source.

**Rules.**
- **Nothing is copied.** A thread does not retell the scenes; it links them and adds only what is new: the comparison, the development, the connecting question.
- **The order of the source stays one dimension among several** — neither the only one nor hidden.
- **Plan the dimensions before the towers.** List the levels of detail, the main characters and the topics first (intake question 10); then cut the towers so that each can stand on several ways (one scene = one tower, not one chapter = one tower when a chapter holds three scenes).
- **Check it.** `get_world_checks` reports `world.linear` (the towers form one line, like a text), `world.oneLevel` (no levels of detail), `world.noThreads` (no order across the source), and `world.dimensions` (info: what the world has).

## 1.3 Towers

- **Size.** About 4–8 minutes of learning. **A conquest run should ask 8–12 units; more is tiring.** A tower may hold more questions when they are joined into variant groups (below). Split a tower whose path needs more than about 12 steps, and merge one that is too small with its neighbour. `get_world_checks` reports `tower.longConquest` when one conquest still asks more than 12 units.
- **Variant groups** (`"group": "<name>"` on the question). The question on the path, its easier check after a mistake and the spare variants of the same step form one group, usually 2–4 questions; name it after tower and step (`"newton2/a"`). Questions with the same `"group"` share one computed state (the latest answer to any variant decides; intervals run from the group's last answer) and count as **one unit** in reviews, due counts, a tower's conquest and its level percentages; a review or conquest shows the variant known least, while a flow step still asks exactly the question it names. Group only what tests the same step and has the same `about`; all rules, warnings and a complete example: the `knowledge-base` format, section "Grupy wariantów (2026-12-06)".
- **`fact` and `share`** are not for variants: they make questions that ask overlapping **parts** (pairs, sentences, gaps) share those parts, and they copy each answer into the other cards. They do not reduce the load. Use `group` for variants of one step.
- **Questions.**
  - 1–2 key questions (`"core": true`).
  - **No class questions.** A tower holds only what every learner must answer alone, in self-study, in reviews and in the levels. Votes, predictions and opinions of a class live in the teaching paths (1.7).
  - Vary the question forms.
- **Conquest levels.** The recommended setting for every world is:
  - Level 1: at least 75 % of the tower's units answered correctly in one run, however many attempts (`"attempts": "any"`).
  - Level 2: at least 90 %, where each may be wrong once and then right the next time (`"attempts": "one"`).
  - Everything right at the first attempt gives both levels and the distinction "Mistrzowsko".

  Use `levelsSetup` with exactly these two rules and `openAt: 1` in every new world. A world that has another setting (for example three levels: 75/85/95 %) keeps it until the owner decides; when you improve it, ask: "Switch to two levels, or keep three?"
- **No mock tests.** Do not build a "mock test" revision or tower: conquering a tower is the test.
- **Spiral.** A topic may have several towers above each other: everyday, precise, orders of magnitude (field "Stopień dokładności" in Fizyka).
- **Subjects that start with calculation** first get towers without formulas, starting from an everyday experience (the seesaw); the question asks why it happens or what changes, never about the experience itself.

## 1.4 Questions

**Graded by the computer only.**
- Avoid `form: "flash"` (self-assessed) as far as at all possible. Use `one`, `many`, `truefalse`, `match`, `order`, `build`, `number` (with `unit`/`quantity`), `date`, `gap`, `text` with accepted answers, `point`, `code`, `interactive`, the reading tasks on a Library passage `lines`, `label`, `span` (the passage by `work` + `locator`, never copied), and generated questions (`params`; the names `i`, `it` and `this` are reserved — `guide-generators`).
- Typed answers (`text`, `gap`) list every accepted form: inflections, digits, forms without Polish diacritics. The first form is the canonical one.
- A gap has one blank. Avoid gaps whose answer has real synonyms; if that cannot be avoided, accept the synonyms. In a gap with choices, never put a synonym of the answer among the wrong options.

**Worth asking.**
- No general knowledge. A question that common sense, elimination or the form of the options answers is worthless.
- Interesting and quick to read: "Czy fizyk może powiedzieć, że szkoła zbliża się do mnie?" is good; "Co się porusza?" is not.
- Ask only what was explained. A question tests what a slide in its chain taught: in its own tower or in a transitive prerequisite. If no slide teaches it, add the content to a slide or delete the question.
- **Ask only what was already told, in order.** On a path a question comes after every slide it needs, not merely after one slide that mentions the answer's words. "Which legend is the oldest?" belongs after all the legends, not after the first. A validator that only looks for the answer's words on an earlier slide misses this; check the order by reading.
- Every question must be understandable on its own, because it comes back in reviews without its tower. Name the book, the place and the person. Never write "here", "in this pericope" or "according to the commentary".

**Feedback on every answer — a must.**
- `one` and `many`: every option has its own sentence in `"feedback"` (one per option, same order) that says why it is right or wrong. `get_world_checks`: `question.noFeedback`.
- Every other form: the question's `"explanation"` (2–4 sentences shown right after the answer). `get_world_checks`: `question.noExplanation`.
- **Every question names the slide that explains it** in `"explain"` (entries opened from the question after the answer — also in reviews, where the path is not around). `get_world_checks`: `question.noExplainSlide`.

**Options.**
- Wrong options are credible: same field and register, often a real fact from elsewhere, never silly; a separate claim, not the correct one with an error pasted in.
- The correct option is the longest in at most 3 of 10 choice questions and not the shortest more often than chance (`tower.longestCorrect`). For learners its position does not matter: the app shuffles the options of every choice question.
- Three more rules per tower, also in `get_world_checks`: the correct option is the only shortest in at most 3 of 10 choice questions (`tower.shortestCorrect`); the options of a question stay within 40 % of their mean length, except in at most 3 of 10 questions (`tower.lengthSpread`); and from 8 choice questions on, no stored place holds the correct option in more than 45 % (`tower.positionSkew` — learners see the options shuffled, but the stored order shows the author's habit and is what exports and other tools read).
- Every wrong option that stands for a typical thinking error gets a tag (`tags`). Tags are short, lower-case and hyphenated, and they name the error, not the option (`myli-narratora-z-autorem`).
- Do not offer choices where the answer becomes obvious.

**Lifetime.** A question that is still the same question keeps its `ref`, because learners' history hangs on it. A rewritten question gets a new `ref`, and the old one is removed explicitly.

**A question that contains another: `"covers"` (24 December 2026).** `"covers": ["@question", …]` names the easier questions that a right answer to this question already contains. A right answer then counts for them too (the Guardian of Knowledge of their tower no longer asks them), but they come up for review earlier than a question answered itself; a wrong answer takes nothing away. Write it **only when a right answer is impossible without knowing the other**: "Jak Józef jest spokrewniony z Abrahamem?" contains "Kto jest ojcem Izaaka?"; "Ile to 12 · 15?" does not contain "Ile to 12 · 10?". Never because towers depend on each other (that is `needs` / the prerequisite fields), never for two questions about the same fact (a shared `"fact"` already counts them as one). Only questions, never the question itself, no circles; name the nearest easier question — the app follows the chain. Import warnings and `preview.covers` in `get_world_checks`. Details: `guide-parts` §3a.

## 1.5 Slides and text

- **One thought per slide.** A task or explanation slide is short: usually 1–4 sentences, short sentences and concrete nouns. A slide that tells a story or discusses a text may be clearly longer if it stays understandable and is not overloaded. The measure is whether it holds the learner. (`slide.long` is only a hint, info.)
- **Stories are told, not summarised.** The brevity rules of this guide (one thought, short main way, short overviews) are for explanations and tasks. A legend, an event or a scene is told: who, where, what happened, what was said, how it ended — usually 80–200 words, split over two or three slides when it is longer. A one-sentence summary of a story ("Nicholas secretly gave three girls a dowry") is a defect, not brevity. Good: "A ruined man in Patara could not give his three daughters a dowry, and without one they had no future. One night Nicholas threw a bag of gold through his window and left unseen. He came back for the second daughter. The third time the father ran out after him and caught him; Nicholas asked him to tell no one."
- **Alternate.** One or two slides, then one or two questions about exactly those slides. Never more than three slides or two questions in a row, and never a block of questions at the end (1.6). The question comes right after the slide that prepares it.
- **Anchor first.** Start with 3–5 landmarks and add 2–3 things at a time. Give the full list or order only at the end. Leaving out a detail is better than burying the learner.
- **An entry specific to the subject,** not one template for every topic: each book or field has its own key (Mateusz through five speeches, Łukasz through the journey); the plan and the towers grow out of it.
- **One line, without hesitation.** Do not write "nie jest pewne" or "komentarz nie rozstrzyga". Choose the best-founded reading and tell it consistently. Disputed points go to one slide "Dla dociekliwych" at the end.
- **Concrete and relational.** Join every precise term to an everyday picture and say what it changes between the people or things involved.
- **Read as the learner.** Before delivering, read every slide as the learner stored in `settings.audience` (age, what he brings). Every word this learner might not know — in a religious subject for learners without religious background: council, cult, relics, hagiography, archimandrite — is explained at its first use or replaced.
- **Terms.** Explain a difficult term at its first use, in the same tower or in a required tower. A term that is itself a concept gets its own tower. "Pamiętasz", "znasz już" and "jak wiesz" are allowed only when the knowledge is in the prerequisite chain. Keep one register for the audience (1.0a). Cut asides that add nothing.
- **No meta-text.** Not "kliknij dalej", "to już nie cytat, lecz ćwiczenie", "wspólny mianownik" or "trzymaj się tego, co mówią źródła". The introduction of a path (1.6) says what the path explains, not how the app works.
- **Comparisons.** Never list parallels such as "X — Y; A — B" without context. Each comparison gets its background (who, what situation), the exact quote, and one sentence on what the two sides share.
- **Sources.**
  - Use sources whenever they exist. Working without sources needs the owner's explicit instruction.
  - Work from the full text in the library (`read_text`); study guides are a second source only.
  - Quote only what you have read, exactly, and never from memory. Do not inflect words inside quotation marks; rebuild the sentence around the quote.
  - Cite as a library citation with the exact place wherever possible: `[@key, locator]` ("J 21,15-17", "s. 45", "nr 24"). At most one short quoted sentence per slide, attributed to the right speaker.
  - Mark your own interpretations ("tych porównań nie ma w źródłach — robimy je sami").
  - **Two independent sources** for every date, number and disputed claim. When they disagree, use a wording both support ("according to the oldest Life …", "in the 9th century at the latest"), or put the dispute in "Dla dociekliwych". One website is never enough.
  - **Web sources that are not in the Library** are footnotes, never a "Źródło: …" paragraph: `[^1]` in the text and `[^1]: Publisher, [Title](https://…), year.` at the end of the slide. Library works stay library citations `[@key, locator]`.
- **Original languages.** Write the original first and the transliteration in italics after it: ἀποκάλυψις (*apokalypsis*). Check Greek against a dictionary of NT and LXX forms. Write Hebrew with consonants only.
- **Literature.** A reading tower tells nothing that comes later in the book.
- **Drawings** where they explain (chart, diagram, tree, timeline, `animation`/`drawing` for forces, motion, rays, circuits), always with words that say the same thing; the MCP examples (I8) are suggestions, never templates.
- **Drawings that move** (`"drawing"` with `"vars"`, `"controls"`, `"sim"` on a `show` step; details and examples: `guide-visuals` §9a–9b).
  - **When:** only where seeing or doing shows what words cannot — motion, how one quantity depends on another, an arrangement in space. Where it would repeat a sentence, leave it out. No number per path: the material decides, slide by slide.
  - **Which role** (choose per step from the story of the path, note the reason in your builder notes): *observation first* (before the explanation, one task saying what to watch; strong for a visible, slightly surprising phenomenon, weak without a clear task); *leading forward* (a goal that moves the learner on and may count like a question; strong for skills — set, balance, build — but needs help after a failed attempt and costs time); *confirmation after the explanation* (safe but weakest, easily skipped; for abstract ideas); *depiction only* (sparingly, no controls, nothing that carries content alone). "Predict first, then see" (`"predict": true`) strengthens the first two where there is really something to predict.
  - **How:** one drawing shows one thing, with two or three controls at most. Phone first: a drawing the learner operates gets its own short slide (one or two sentences: what to do, what to watch), the reasoning comes on the next slide. Choose numbers so that different quantities never show the same value. A value appears once (a label or a readout, not both). Check every drawing at the start values and at both ends of every slider with the layout check of `guide-visuals` §9b; what you did not check, report as not seen. `"alt"` and the slide's words still say what the drawing shows.
  - **Pictures in questions** (2026-12-10): a question that describes arrows, directions, angles, a circuit, a lever or rays in words gets the picture instead — `"drawing"` on any form but `interactive` (drawn above the prompt on every card, full screen on request, never graded), `"optionDrawings"` for `one`/`many` (one picture per option, still, 2 × 2 on a phone; the option keeps a short caption). With `"params"` the picture reads the drawn values by name, so a generated question draws its own numbers. Never write the asked value as a label of the picture (the import warns). Format and examples: `knowledge-base`, "PICTURES IN QUESTIONS"; a complete `interactive` question right after it. Check each with `check_drawing` (`{"question": …}`).
  - **Maps** (```` ```map ````, question key `"map"`) get the same treatment: only where place, distance or route explains something; never names that give the answer away.
- **Formatting.** Use the format's own markup: paragraphs, `> ` quotes with `> — Author`, `[^1]` footnotes (`[^1]: …` at the end of the slide; the inline form `^[…]` means the same — use one form per world), `[[words|@entry]]` links, and colour `[words]{.red}` used sparingly and always for the same role.

## 1.6 Paths and branching

**Shape.**
- Home → road → tower → road → tower. Every path ends at its tower or at an outer fork.
- Exactly one start and one end. Every step is reachable, and every question has both `right` and `wrong` edges.
- Use stable step `id`s (for example `s<key>`) so that learners' positions survive re-imports.
- A road slide (no tower) belongs to the way onward.

**A path is the world's reference work.** It is written like a good teacher who explains to one person, calmly and in the order that makes the thing clear. It is the lowest level of the world: whoever wants to know how something works walks or opens the path. It does not test and does not repeat — the tower does (1.3).

**Small portions.** One or two slides that explain, then one question about exactly that, sometimes two; then the next portion. A wrong answer leads to help and an easier question (below), never to the same question again.

**One way.** A path has one way from its start to its tower.
- **Start with the thing itself.** A path may begin with one introductory slide (a `show` step, without any choice): one or two sentences on where the learner stands — only what the prerequisite chain gave him — and what this path explains. It speaks about the path ("Na tej drodze: …"), never "W tej wieży". Leave it out where the first slide is clear by itself.
- **No fork at the start by default,** no "I know it / explain it to me", no first task before the explanation. Who already knows goes to the tower and conquers it; placement and `skipWhen` (below) shorten the way for him without asking.
- **Two, rarely three ways** only when the material itself has them (two methods of the same calculation, the same scene told by two witnesses): a `choice` with `of` and `hold`, whose branches rejoin. `get_world_checks` notes every fork on a self-study path (`path.roads`, info; `should` above three options): keep it only where you can say why.
- **What the learner already knows is skipped** without a question: `"skipWhen": {"type": "knowness", "of": "@topic", "band": "learned"}` on a main slide; every condition works, `value` included.

**The end.** A path ends with the question of its last portion, or with the slide after it when the thought needs one. **No closing block, no summary quiz, no `review` step, no question asked again** — neither itself nor another variant of its group. The tower tests what the path explained. `get_world_checks`: `path.repeatsAtEnd`.

**Roads, the common part and completing the hexagon** (how the app decides; `mountain.ts`).
- **A road** is one way from `start` to an end. Roads are decided **only at `choice` steps** — one road per option (an option that returns to the same choice is a detour, not a road). Exits of a question (`right`, `wrong`, `wrong:<tag>`, `partial` …), conditions and `skipWhen` do **not** create roads: their branches belong to the road they are on.
- **The common part** = the steps that lie on every road. A step is in it when every option of every choice before it leads to it (on a path with one way: all of them, except help).
- **Completing the hexagon** requires only the common part: every question there known (or the learner went through to an end and reached the goals). Questions on one road never block completion and never have to be answered on the other road.
- **Every answer counts** wherever it is given for the learner's history and for the knowness of its card. The conquest of a tower (through the question's `"about"`) needs answers given elsewhere than on the tower's own path — in its run, a review, a story (1.8a). The warning „Pytanie … leży tylko na niektórych drogach" appears only for a question on some roads that is neither about the path's tower nor marked `"optional": true` (or `"predict": true`).

**Two kinds of branching.**

| | Inner branching | Outer fork |
|---|---|---|
| Where | inside a path | a place on the map |
| Branches | rejoin; same target tower | lead to different towers |
| For | help after errors, another explanation form, skipping what is known, chapters in free order; rarely two ways to the same thing | choosing a direction |
| How | `choice` with `of` and `hold`, `onWrong`, `wrong:<tag>`, `partial`, `rightOnRetry`, `onRight.skip`, `skipWhen`, `chapters` | `choice` with `of` (describing slide) and `hint` per option; `condition` as ticket |
| Map | small loop at the tower; help never counts | interchange with branches |

**Help after a mistake** — the same standard for every world, not a question for the owner. In most current worlds the right and the wrong answer lead to the same next step; that is the largest defect.
- **Every wrong answer leads to a slide that explains,** written for that purpose (`h1`, `h2` …, `"remedial": true` when it is its own step): never a slide of the main path and never the same sentences again.
- **It explains the specific error** wherever possible: one help slide per frequent error tag (`"onWrong": {"byTag": {"<tag>": ["@help"]}}`) with a general help slide as the fallback (`"onWrong": {"show": ["@help"]}`). This costs work and is the best form; start with the core questions and the most frequent tags.
- **It really explains:** another approach than the main slide — the worked steps, a picture, the counter-example that shows why the wrong idea fails.
- **It does not infantilise:** no consolation formulas, no praise, no diminutives, no baby steps for what was not the error. It speaks to a capable learner.
- **Then, where useful, one easier helping question** (`"onWrong": {"check": "@easier"}`, a variant of the same group, 1.3), then on (`"then": "continue"`). No return to the source, no asking the same question again (`"then": "retry"` only where the owner asks for it).
- **Checks:** `path.wrongSameAsRight` (a question whose `wrong` reaches the same step as `right`, without help), `mistakeTag.noHelp` (error tags that no help answers), `path.helpRepeatsMain` (help that shows a slide of the main path; the import also warns `repeatsMain`). Link help slides to the tower of the question, or the import warns.

**The adaptive core of every path** (the pattern is `example-adaptive`):
1. Short text, question, and on a wrong answer the help above. If an understanding question is answered correctly, `onRight.skip` may drop basic slides.
2. For `many`, `match` and `order`: `partialAt: 0.5` with a `partial` edge to a help step (`remedial: true`).
3. Before the last portion, `{"type": "session", "since": "<first step>", "wrong": {"op": "ge", "than": 3}}` leads to a recap slide (`remedial: true`).
4. The question of the last portion, with a worked solution in its `"explanation"`. Then the path is over; the tower tests and repeats.

**Explanation forms, not copies.**
- Do not build three complete copies of a path for children, school and adults, and do not ask "Jak mam to opowiedzieć?" before anything has happened.
- Keep one short main way. Offer another explanation **where a difficulty appears**, after a wrong answer: `wrong:<tag>` → a `choice` with `of` and `hint`, whose branches are help steps (`remedial: true`) that rejoin. Name each form by what the learner gets: "Z przykładem", "Krok po kroku", "Krótko". All forms use the same facts and questions.

**The ladder of paths.** Overview ("Kim był ksiądz Bosko?") → short stage paths → deeper paths through `detour` (`optional: true`). At most 3 levels inside each other, and no cycles. Keep overviews short.

**Bridges** (the same scene in several books, Gospels ↔ Apocalypse, one subject ↔ another world) are designed as one layer for the whole world, not added link by link. A bridge requires every tower it uses.

**Tickets.**
- A ticket comes only from the unit's "Wymaga", from an option's `condition`, or from a `condition` step.
- A line's ticket never requires more than the line's first tower.
- Conditions on the current run (`session`, `lastAnswer`, `streak`) are not tickets.

**Forks.**
- A fork describes itself: its slide goes in `of`, and each option has a `hint` of at most 100 characters. Its label is a short line name of at most 32 characters.
- Do not put a separate describing slide before the fork.
- Use `hold: true` when the learner must always decide.

**Experiments** are their own story and still end at one tower; no compulsory "try it yourself" in every tower.

## 1.7 Self-study and teaching: shared towers, two kinds of paths

A lesson for a class is prepared **entirely differently** from a path one walks alone. The two share the towers (what is learned and conquered) and the content entries (slides, tower questions). Teaching paths are a separate part of the world over the same towers and tower questions, and **the two kinds of paths are never mixed**.

| | Self-study | Teaching |
|---|---|---|
| Who | one learner on their own | the teacher leads, the class follows live on their devices or the projector |
| Mode in the app | "Uczę się" (every learner) | "Prowadzę" in the ☰ menu of the world map (teacher or administrator role in the class area) |
| Paths | `"use": "self"` at the top of every self-study path | `"use": "lesson"` at the top of every teaching path |
| Order | explain, then ask, portion by portion | ask first (a vote), then explain the errors the class showed |
| Answers count | yes (they start the review clock; the tower is conquered only by its own run, 1.8a) | the class questions never count; tower questions answered in the lesson count for each student |
| Towers | the same towers, at the same places | the same towers, at the same places |

On the world map the towers stay; only the lines change with the mode. A path without `"use"` is shown in both modes — do not build such paths any more. A student alone never sees a teaching path.

**Self-study path** (every tower needs one; without it a learner alone never reaches the tower):
```
(an introductory slide, where it helps)
→ one or two slides → question → right: on   wrong: own help slide → easier question of the group → on
→ the next portion, in the same way … → the question of the last portion → the tower
```

**Teaching path** (`"use": "lesson"`, through the same towers):
```
short situation (without the answer) → class question: everyone votes ("predict": true)
→ explanation depending on the answer:  right → short confirmation why
                                        wrong:<tag> → explanation of exactly this error
→ tower questions (now with knowledge; they count) → exit ticket: three individual tower questions
```

**Class questions** show the teacher what the class thinks: votes, predictions ("Which ball lands first?"), opinions.
- Separate question entries with `"use": "lesson"` and **without `about`**: they belong to no tower and never appear in a tower's run, its levels, reviews or the learner's knowledge. `get_world_checks` reports a class question inside a tower (`question.classInTower`).
- In a teaching path the step is marked `"predict": true` (I3): shown and evaluated for the vote and for branching, never counted.
- One decision, four options, and every wrong option a typical preconception of the class with a tag, each with its explanation step.
- Never use a tower question as a class question, and never a class question as an understanding question.

| Role | Where | Counts |
|---|---|---|
| Class question (vote, prediction) | teaching path, before the explanation | no — and it is in no tower |
| Understanding question | right after the slide | yes |
| Check after help | after an error, easier (same group) | yes |
| Exit ticket | end of a **lesson** (teaching path or session); a self-study path has none | yes |
| Key question | placement, gaps | yes |

**Choosing what to build.**
- Every tower: a self-study path with `"use": "self"`. It is never reused as a lesson.
- Teaching (intake question 4 says a class is involved): separate paths with `"use": "lesson"` through the same towers — votes first, group work, an experiment, the exit ticket. A world may have no teaching paths when the owner asked for self-study only.
- The use flag on single steps (I4) remains for older shared paths; new worlds do not need it.

**The teacher plans the lesson** from a start and a target over the teaching paths, and may skip, add and move items; write teaching paths so that any route through them works.

**Projector rule.** Every teaching path can be led on a projector: each slide is understandable without clicking, and each question fits on the screen. A lesson ends with three individual tower questions (exit ticket).

## 1.7a Stories, worksheets and class sessions

The towers and their question groups are the **one core** of a world. Above the towers and their paths, a world may have **layers** that walk through the same core differently — read `guide-layers` before building one, and `guide-stories` for a story:

- **Stories** (`episodes`) are the level above the paths: they span **several towers**, and several stories may run through the same towers. Everything goes that tells: a novel, an audio play, a podcast, a film, a story the learner plays.
  - **A story has prerequisites and introduces new knowledge, like a tower:** `"needs": ["@tower", …]` and `"introduces": ["@tower", …]` on every episode. `"needs": []` says that it is open to everyone — a good first story of a world is. The app shows "Najpierw: …" where something is missing (a hint, never a lock), puts the story on the map and into the panels of its towers. `get_world_checks`: `story.noNeeds`, `story.needsBoth`, `story.needsGap`.
  - **Questions inside a story are optional.** A played story asks and reacts ("Sowa z rysą"), a podcast only tells. Neither is better and no check pushes either; choose what the story needs, with the owner.
  - **After every story the app offers the same three ways,** computed from the story's links — the author writes nothing: all question groups linked to the story; only those answered wrongly in it or not asked yet; nothing. A group answered correctly in the story is not asked again on the second way.
  - A story never replaces the paths: help after a wrong answer comes from the base, and who wants to look something up goes to the path.
- **Worksheets**: a printable sheet (A4, answer key separately) that the app also plays, phone first — intermediate steps, number + unit with tolerance, formulas from blocks, self-check.
- **Class sessions**: an ordered list of items a presenter shows (slides, a path, part of an episode, a worksheet phase, class questions).

Rules that keep the world good:
- **The base comes first and stays the fallback.** A layer without good base help after mistakes is worse than none.
- **Nothing is copied** (1.1, 5): layers point at towers, groups, slides and questions by `@name`.
- **Knowledge is per group.** A story's concrete question ("How heavy is the rocket?") becomes a **context-bound variant** — `"scope": "narrative"`, `"owner": "@episode"`, the same `"group"` and `about` as the base question that asks the principle with other data. It counts for the group, but it is **never** asked in reviews, conquests, placement or games — only in its episode and in the check after it. Every such group needs a base member (`layer.boundNoBase`).
- **One path to one tower stays base.** What explains one tower is that tower's path; a story is for what crosses towers. Story units ("Jednostka opowieści", "Część opowieści", "Linia (opowieść)") and their flows are base; migrating a world adds episodes next to them (`guide-layers` 8).
- **Class questions** stay outside towers (1.7): votes without a correct answer use `"use": "lesson"`; a graded class question that should count uses `"scope": "class"` with its session as owner.

## 1.8 Map, tags and world size

**Rules for every world.**
- One world grows: a new goal (a competition, a class) gets tags, not its own world. Worlds stay separate and are linked with `@@handle:`; links are offers, never prerequisites.
- A new world starts with about 20 towers of the final world (after the pilot, 1.9) and grows from general to detailed: orientation, outline, part-by-part reading, then study towers. 20 towers for a novel is too thin; about 75 was right for "Dżuma".

**Tags.**
- Read the existing tags (I5) and reuse them. Tags form a network with levels (a subtag may have several parents; a parent shows every tower below it). Typical: competition and stage, thread, topic — never "suits a lesson" (that is the path's `"use"`).

**Implied knowledge — switch it on.** `settings.implied` with `"on": true` (defaults: `weight` 0.5, `decay` 0.5, `threshold` 0.85, `spotCheck` 0.1; `"placement": true` lets a passed tower in placement credit the towers it requires): right answers on harder questions count as evidence for the prerequisites, so a learner working at the top is not asked the basics again and again. Trap questions get `"alwaysAsk": true`; towers whose questions do not prove their prerequisites (history-of-science towers, for example) get `"evidence": false` on their questions. A variant group is one piece of evidence. Exact keys and an example: the `knowledge-base` format.

**Placement.** Add `explore` ("Sprawdź, ile już umiesz") before long prerequisite chains and as an option at the start of every world from medium size up. Declare it once per scope. Biographical towers keep their story and get no separate placement.

**Question paths** (`paths`, the signpost "?") were removed on 20 December 2026: the app does not show them, an import ignores them with one note, and importing the whole world deletes the old ones. What such a path led through is a story (1.7a); the question itself is a good title for it.

**Sizes.**

| Size | Towers | Today | Shape |
|---|---|---|---|
| Small project | 10–30 | Romantyczność (14) | one start path, placement, one story open to everyone; 1–4 areas; one import file |
| Medium | 30–100 | Konkurs Teologii (31) | 3–8 areas; tags for stage and goal; some stories |
| Large | 100–300 | Literatura (190), Pismo Święte (203), Fizyka (233) | two area levels; ladder of paths; placement per area; bridges; implied knowledge |
| Giant | 300+ | none yet | multi-level tags; the map shows only the chosen slice (C2); above ~400 towers or 20,000 elements: one world in parts (below) |

**Splitting a huge world into parts (10 December 2026).** A world with more than about 400 towers, or more than 20,000 elements (one import file holds at most 20,000), is split into parts. The parts stay one world; learners load only the parts they study.
- **Cut.** Parts of about 50–400 towers, each a coherent area — a book, a period, a topic — with few prerequisites into other parts. Prerequisites across parts point to foundational or earlier parts, never in a cycle.
- **Shared file first.** ONE file without `"part"` and without `"wholeWorld"` holds what every part uses: kinds, templates, settings, views (also the world-map view), the tag entities (the tag tree), revisions, rewards, graphics. **Never use `"wholeWorld"` without `"part"` in a split world** — it would delete every other part.
- **One file per part:** format `recreatio.cogita.course` with `"part": "<name>"` and `"wholeWorld": true`. It holds the part's towers with everything about them: questions and slides whose `"about"` points to its towers, help slides, and the part's flows (paths, stories). `"wholeWorld"` then removes only items stamped with THIS part that the file no longer contains; things without a part are never removed by a part file. An entry belongs to the part of the file it last came with (stored as `_part`).
- **Flows stay in their part** (or end at a tower of a part the part requires). A flow touching more than 40 towers is loaded for everyone.
- **Across parts,** name towers by their lasting names (`@name`). **Import order:** the shared file, then the parts from the foundations upward — a referenced tower must already exist.
- **Part names** are short, stable and human: learners see them in the part picker. A number prefix orders them ("01 Foundations", "02 Algebra"). The name is the key — keep it unchanged across re-imports.
- **What learners see.** When someone opens the Nauka of a world with at least 2 parts and at least 400 towers (or 5,000 entries), the app first loads only a small sealed index and asks which parts to load (remembered per device, changeable in the map menu, or "load the whole world"). Towers of other parts that the chosen parts require are loaded too, drawn grey outside the dashed outlines of the loaded parts; paths that lead into unloaded parts end at the border. While only parts are loaded the base is read-only: editing, imports and deletions need the whole world.
- **Classes.** A class sub-world (a view with `forClass` and `landscape.only`) makes its students load only the towers given to the class plus, greyed, what those require — they get no picker. It orders what students see and load; it is not a protection.
- **The index** (doc kind `worldindex`, sealed like every entry; the server never sees parts or tags) is built automatically by an author's browser — 45 s after a save or import, or when an author opens the whole world and it is missing or stale. Never put it into an import; it is not in exports nor in `get_knowledge_setup`. Things referenced by more than 12 towers and all tag entities count as shared (always loaded).

## 1.8a The world model: one measure, ranks, attack, laboratories, helpers (18 December 2026; laboratories 22 December 2026)

The app computes everything the learner sees on the map — tower level, fading, region share, rank, attack, situations — from **one measure: evidence per question group**. It is never stored as a verdict; the map, the rank and the situations cannot contradict each other. You write the world as before; this section says what the model reads from it.

- **What counts as evidence.** Fresh right answers on a tower's questions, per question group (variants of one question are one group). **What never counts:** answers on the tower's **own** explanation path (one can page back there; they only start the review clock), class votes and class predictions (`"use": "lesson"`, `"predict": true`). So a tower is conquered only by proof elsewhere — in an attack, a battle, a review or a laboratory — never by clicking through its path. Levels keep the rules of 1.3 (level 1 from 75 %, level 2 from 90 %), now from fresh evidence; a conquered tower stores until when its level holds and then fades.
- **Region.** Its share is weighted by effort (high towers count more): not discovered, discovered, mastered. It shows how many towers are attackable now (all prerequisites conquered). A prerequisite into an **earlier** sibling region is the normal build of a subject, not an error; `get_world_checks` and the import warn only for a prerequisite into a **later** sibling region, regions that need each other in a circle, and a region of 5 or more towers whose towers hardly need each other.
- **Ranks** read a region: 1 under the first threshold; 2 from it and every core tower started; 3 from the second and every core tower conquered; 4 from the third and the region's laboratories finished (a region without a laboratory reaches 4 at the third threshold). Never awarded, computed, and a rank **wobbles** for `graceDays` before it drops. Core towers are computed (the towers most others build on); mark more with `ranks.core`. Settings, all optional:

```json
{"settings": {
  "ranks": {"thresholds": [25, 60, 90],
            "names": {"pl": ["Rekrut", "Łącznik", "Żołnierz", "Dowódca"]},
            "graceDays": 7, "core": ["@kwasy"]},
  "helpers": [{"name": "Sowa", "stories": ["@odc-1", "@odc-2"], "freedBy": "@odc-1"}],
  "figures": {"knights": true, "defenders": false}
}}
```

`thresholds`: three ascending shares (1–100) for ranks 2–4. `names`: four names per language `en`/`de`/`pl` (or one list of four for all) — in a history world "Rekrut, Łącznik, Żołnierz, Dowódca"; conditions never change. `graceDays` 0–60. Problems and unresolved `@refs` are reported by `check_import` with their path (`settings.ranks.thresholds`, `settings.helpers[0].freedBy`).
- **Two buttons per region: Trenuj and Atakuj.** *Trenuj* picks the towers just above the learner's rank and leads through their explanation paths — so write good explanation paths (1.6). *Atakuj* is placement and conquest in one: **about 12–20 questions whatever the size of the region**; in big regions first one question per subregion, then deeper where it is unsure. A right answer is evidence for the tower and its prerequisites and the next question goes higher; a wrong one goes one level down. Before it starts, the learner rates himself ("jestem tu nowy / trochę znam / znam dobrze") and predicts how many towers he will hold; the result is honest per tower (conquered, unsure, not yet). The battle for one tower is the same in small and shows its size first.
- **Time.** The clock comes from the contest rules and is multiplied by the question's **`"time"`** factor (default 1): give calculation or reading-heavy questions 2–3 so they are not disadvantaged; fast right answers earn a bonus (its window grows with `"time"` too). Explanation paths have no clock.
- **Difficulty and work.** Two decimal numbers, 1 = an ordinary question (left out: 1), range 0.2–10: **`"difficulty"`** — how hard it is to *find* the answer, `"time"` — how much *work* it is. A right answer is worth the usual points × `"difficulty"` × `"time"`: 0.8 for something easier than the rest, 1.3–1.5 for several steps of thought, a trap, something to combine from two places, 2 and more only for the few hardest; long but simple = only `"time"`. Leave most questions without either: when everything is hard, nothing is. It changes points only, never what is known or the way through the towers.
- **Situations.** The map offers two or three a visit: defence (fading towers), ready to attack, the next part of a story, a wobbling rank. You provide nothing; they appear when the world has what they need (stories with towers, towers that can fade).
- **A laboratory = a worksheet, on the map a ruin the learner rebuilds.** Every laboratory, in every subject, is the same house in stages 0–10: a ruin, then cleared, foundation, scaffold, half walls, walls, openings, roof beams, roof, windows and door, and at 10 finished, with light in the windows (the simple graphics show one mark in three states). The stage is the finished share of its tasks **by their `"weight"`** (default 1, the weight of the assessment) in tenths, rounded down: the first finished task gives at least stage 1, stage 10 only when everything is done. Knowledge in the towers, reviews and fading never move it, and the highest stage is kept. The author writes nothing for it, and nothing of its content is shown on the map: its name says what it is about.
  - **It stands like a tower.** The towers it needs (`"needs"` in `mapHints.labs`, else the towers of its `"review"` phases) are its prerequisites. So it is placed after them, in the region holding most of them, raised and sized like a tower with those prerequisites, with a road from each; it never stands at a hub (guide-world-map §11.2).
  - **Going in is always possible.** Its panel names the needed towers not conquered yet as what would help. Going in, the camera goes closer to the building and the bench grows out of it; going out, the bench shrinks back into it and the camera returns to where it stood. One device setting reduces this to a soft change (guide-world-map §9.1).
  - **Rank 4 (Master)** of a region asks its laboratories finished: a laboratory counts as finished at stage 10, for the lowest region holding every tower it needs.
  - **Let the computer check every task**: a question with a correct answer and a `"group"` (steps, `final` or formula; scope `"worksheet"`), or bench work with `"goal"`, `"check"` or `"criteria"` (guide-workspaces 18). A task with neither is reported (`fortress.noCheck`, a code that keeps its old name). A right answer in the laboratory counts for the groups and their towers.
- **Helpers.** A helper group (`settings.helpers`) is a set of characters tied to **episodes** (`stories`); it is freed once by `freedBy` (a short first story — default the first listed — or `"any"`), then travels the island; speech bubbles stand where its next story begins and wait in grey with "najpierw: …" when a tower of its `needs` is missing. The episodes must name towers (`needs`, `introduces`, links) (`helper.noTowers` otherwise).
- **Figures.** `figures.knights` (default on) draws the conquering knights as figures (`figures.defenders` is still accepted and draws nothing: laboratories have no figures); they are always off with reduced motion and the simple graphics, and the learner can switch them in the map menu.
- **Author checks.** Of the map — `check_import` warnings for a base with `mapHints` and the panel "Sprawdzenie mapy (dla autorów)": `regionLoose`. Of the world — `get_world_checks` and "Kontrola świata" (they never block): `helper.noTowers`; `fortress.noCheck`; `mistakeTag.noHelp` (a mistake tag without help); `question.untaught` and `question.noPath` (a question no path teaches). `get_world_checks` does not report the map's checks.

## 1.9 Process

0. **Ask the owner** (1.0a) and store the answers (`settings.audience`). Do nothing else before.
1. **Read** (1.0) and state the format dates you rely on.
2. **Plan the towers**: goal, direct prerequisites, area and tags per tower, the dimensions (1.2a), the stories with what each needs and introduces. Check for equal steps and for no cycles.
3. **Pilot.** Write a few complete towers — path, help slides, variant groups — and let the owner walk them in the app (on a phone) before the rest is written. Then write the first 20 towers completely, then grow. **Also when the request says "final JSON"** or the world is small: deliver the pilot first and say why. In one five-tower world every content defect the owner found later would have shown in a one-tower pilot.
4. **A new base:** connect its library sources (Settings → sources, `settings.sources`) **before** the world import; otherwise references to library works are blocking errors.
5. **Check the import before delivering.** Send the finished file through the MCP import check (I12). It writes nothing and returns exactly what the app's import would say. Deliver only a file with zero errors, and explain the remaining warnings. **Zero errors proves only that the file imports** — not that a slide explains anything, that a story is worth reading or that a question was prepared. Content is tested by the review (9) and the owner's walk (3). **Expected map notes:** `map.unreachableSteps` appears on paths with help steps (help is reached only from wrong answers) — also in Fizyka; it is not a defect — report it only when a step of the main way is listed. Since 11 December 2026 `map.lineStartsMid` is reported per path only when the mid start is on the main way (help steps excluded; the rest is one aggregated info line), and `map.cardsWithoutSlide` only for towers where no slide of the tower's story unit comes before a question group at all (the rest is one world-level info line): a group is taught by the slides of its unit as a whole, not by one slide per question. This applies to every Recreatio import you prepare.
6. **Deliver one idempotent file** that holds the whole world, not a chain of patches (`"wholeWorld": true` when the file is the whole base). Removals go into it explicitly (`{"ref": …, "remove": true}`); before removing, check with `get_entry` that nothing else points to the entry. A file holds at most **20,000 elements, removals included** (the format's limit; Fizyka is one file of about 10,500). A world above that, or above about 400 towers, is split: one shared file without `"part"` and `"wholeWorld"`, then one idempotent file per part with `"part"` and `"wholeWorld": true` (1.8, "Splitting a huge world into parts"). Never import yourself: the owner imports, and the MCP is read-only. **Tell the owner** that changes to existing elements are unticked in the import preview until he accepts them: he presses „Przyjmij wszystkie” (or reviews each).
7. **Change through the builder.** Keep the world's source in a builder script, never hand-edit output JSON, and rebuild after every change.
8. **Check automatically.** Every rule that can be tested gets a validator: slide length by kind, question after slide, flash, option-length statistics, quotes equal to the library text, prerequisite chain for every question, every wrong edge reaching help, no repetition at the end of a path, conquest units per tower. Also test the flows for dead ends. Run `get_world_checks` (I2) on the live base before you start and after the owner's import.
9. **Review once — not optional.** A model that did not write the text does one correctness review and one walk-through from the learner's point of view, with concrete findings. Then do **one** repair, and stop.
10. **When the owner points out one error,** search the whole world for the same kind of error before you report back.
11. **After the import,** compare the counts in the base with the file and read a few entries.

## 1.10 Improving a world

- **Read the intake and the feedback first:** `settings.audience` (if it is empty, ask the questions of 1.0a), then `get_feedback` for the base, with `state: "open"`. Fix what users reported. Keep what they marked as good.
- **Mark or delete what you handled — always.** Every feedback item you acted on goes into the import file (I6): `{"id": "<id>", "state": "done", "note": "what changed"}` when you fixed it (it stays, with the note), or `{"id": "<id>", "state": "remove"}` when it is no longer relevant (obsolete, about something you removed, a duplicate) — the item is deleted in the same save. An item may point at an entry the same file removes. The preview and `check_import` warn about open feedback on entries your file changes or deletes but does not name. Name the ids in your report.
- Run `get_world_checks` and treat its findings as the to-do list next to the feedback; start with `path.wrongSameAsRight`, `mistakeTag.noHelp`, `path.repeatsAtEnd`, `path.roads`, `story.noNeeds` and `tower.longConquest`. Where the world differs from the recommended standard (for example three conquest levels), ask the owner whether to switch, and do not switch silently.
- Apply a fix in one world to another world only after asking. Propose it, though.

## 1.11 Working with subagents

- Give each subagent a written brief file, about five towers, and its own scratch directory. Run at most about 20 at a time, and ask for one-line answers.
- Match the model to the task: a strong model writes entries, keys, help slides and bridges and does the independent review and the learner's walk-through; a mid model writes and rebuilds towers; a small model only does mechanical checks (counts, links, formats). **Do not use a small model for proofreading Polish** — in Fizyka it made 30 suggestions of which one was real.
- The main agent designs, writes the validators and merges.

## 1.12 Integrity and communication

- **Competitions.** Never reproduce a confidential commission test, never tailor materials to a test before the exam; afterwards discuss topics without the test's question numbers.
- **Copyright.** No copyrighted full texts and no access keys in repositories. Slides are your own summaries.
- **Language.** Content in the world's language (Polish for the current worlds); conversation in the owner's language (he often dictates in Polish or German — read transcription slips by their meaning); prompts for Claude Code in English and self-contained.
- **Acting and reporting.** Act on clear requests, state the assumption you took, and ask only when a wrong guess is expensive — except for the intake (1.0a), which is always asked. Report briefly: the result, the numbers before and after, what the owner must import or decide, the feedback ids addressed, and what was **not** verified.

## 1.13 Checklist

**Intake**
- [ ] The questions of 1.0a are answered (or the assumptions stated) and stored in `settings.audience`.
- [ ] The owner walked the pilot towers — also when "final JSON" was asked for.

**Structure**
- [ ] Many-dimensional, not a text (1.2a); `world.linear`, `world.oneLevel` and `world.noThreads` are absent.
- [ ] Equal steps, direct prerequisites, no cycles.
- [ ] Every tower has questions whose `about` is that tower; a conquest asks 8–12 units (variant groups; no `tower.longConquest`).
- [ ] Every tower has a self-study path with `"use": "self"`; teaching paths carry `"use": "lesson"`; no path without `"use"`.
- [ ] Every self-study path has one way in small portions; every fork that is left has a reason you can name (`path.roads`).
- [ ] No path ends with a block of questions, a review or a question asked before (no `path.repeatsAtEnd`).
- [ ] Every story says what it needs and what it introduces (no `story.noNeeds`, no `story.needsBoth`); at least one is open to everyone (`"needs": []`), if the world has stories.
- [ ] A story's `needs` names only towers and single questions (no `story.needsKind`); its person asks only those before the story; `before` / `welcome` (if any) are one or two friendly sentences (no `story.sayLong`).
- [ ] `"covers"` only where a right answer really contains the easier question; no `preview.covers` findings.
- [ ] Every slide is linked to its tower, or deliberately to none (road slide).
- [ ] Every path ends at one tower or at an outer fork, with one start and one end, and every question has `right` and `wrong`.
- [ ] Forks describe themselves; labels ≤ 32 characters, hints ≤ 100.
- [ ] Levels are 75 % any and 90 % one, or the owner decided to keep another setting.
- [ ] Implied knowledge set (`settings.implied`, `alwaysAsk` on traps, `evidence: false` where a tower proves nothing below it).

- [ ] World model (1.8a): slow-to-answer questions carry `time`; helpers and laboratories (if any) have towers and checkable tasks; `get_world_checks` shows none of `helper.noTowers`, `fortress.noCheck`, `question.noPath`.

**Questions**
- [ ] No `flash` unless unavoidable; everything is graded by the computer.
- [ ] Nothing general, nothing answerable from the form of the options; each question is self-contained.
- [ ] Every question is taught by a slide in its chain and names it in `"explain"`.
- [ ] Feedback on every answer: `"feedback"` per option, `"explanation"` for the other forms; the correct option is longest in ≤ 30 %.
- [ ] Every wrong answer reaches its own explaining slide (no `path.wrongSameAsRight`, no `path.helpRepeatsMain`); frequent tags have their own help (`byTag`); `then: "continue"` unless the owner wants `retry`.
- [ ] No class question in a tower.
- [ ] Context-bound questions (episodes, worksheets, sessions) have `scope`, an `owner` of the right kind and a group with a base member; none sits in a base flow (no `layer.*` must findings).

**Text**
- [ ] One thought per task or explanation slide; story slides hold the learner; alternation kept.
- [ ] No meta-text and no hesitation; disputed points only in "Dla dociekliwych"; help slides do not infantilise.
- [ ] Quotes checked with `read_text`; own interpretations marked; library citations with exact places.
- [ ] Terms explained within the chain; every slide read as the learner in `settings.audience`.
- [ ] Stories told (who, what happened, what was said, how it ended), not summarised.
- [ ] Every date and disputed claim checked in two independent sources; web sources as footnotes `[^1]: Publisher, [Title](url), year.`
- [ ] Every question comes after all the slides it needs, not just one that mentions the answer.
- [ ] Every moving drawing earns its place, has a chosen role (noted), at most three controls, its own short slide on a phone, and was checked at the start values and both ends of every slider (`guide-visuals` §9b) — or the report says it was not seen.

**Map and delivery**
- [ ] Placement before long chains; no `paths` in the file.
- [ ] Tags reused from the existing list.
- [ ] Teaching paths (if any) work on a projector.
- [ ] Library sources connected before the import; the import check (I12) returns zero errors; the owner knows to accept all changes.
- [ ] Open feedback read; addressed ids resolved in the file.

## 1.14 What the current worlds show (6 December 2026)

Fizyka was surveyed whole; the other worlds on samples.

| World | Good, keep | Not yet good |
|---|---|---|
| Fizyka (233 towers) — the model today | a help slide for every step and a worked solution in every explanation; variant groups (7–12 units per conquest); implied knowledge; generated questions; reviewed once by other models | every path opens with a choice of road and ends with a block of closing questions (both dropped on 20 December 2026); one help slide per step instead of one per error tag; no teaching paths |
| Literatura, Bosko, Homer, Pismo Święte | several orders through the same towers; threads across the material (Literatura, Bosko) | no variant groups (Bosko asks up to 26 questions in one conquest); about 1,480 error tags without help (Literatura); help that re-shows a main slide in about 812 places (Bosko) |
| Bierzmowanie | several help slides chosen by error tag; separate teaching paths | no variant groups |
| LAAG | levels of detail with deepenings | temporary; not a model, not judged by the tower-size rule |
| Konkurs Teologii (31) | `explore` before long chains; strict prerequisite checks in its builder | long question blocks; a separate mock-test revision (a defect: conquering a tower is the test) |
| Lekcja - Historia | — | a temporary map of test questions; not a model, not judged by the tower-size rule |

**Shared strengths** of most worlds: feedback and an error tag on every option, library citations with exact places, questions linked to their slide, several orders through the same towers. **Shared gaps:** no variant groups, no real help after a mistake (the right and the wrong answer lead to the same step).

---

## Key to the item numbers (added for agents)

The guide was written together with a list of app features; their numbers appear above. Each is a tool or a key of a format — read its exact syntax with `get_import_format` before you use it, and use only what a format describes as live.

| In the text | What it is | Where to read |
|---|---|---|
| I2 | MCP tool `get_world_checks`: findings per base, tower and path (code, weight must/should/info, the entity, a fix hint); it never blocks an import | the tool's own description |
| I3 | `"predict": true` on a `question` step — shown and branching but never counted: a class vote on a teaching path, a prediction in a story | `knowledge-base`, flows |
| I4 | the use flag `"use": "self" \| "lesson" \| "both"` on slides, questions and steps, the condition `{"type": "mode", "is": "lesson" \| "self"}`, and `"use": "self" \| "lesson"` at the top of a flow — a whole path for one mode | `knowledge-base`, flows; `guide-stories` §8i |
| I5 | the tag list of a world: `get_knowledge_setup`, section `"tags"` (`ref`, `name`, `parents`, `level`, `towers`, `towersBelow`) | `guide-world-map` §5b |
| I6 | `"feedback": [{"id": "<feedback id>", "state": "done", "note": "…"}]` in the knowledge-base import — marks addressed feedback as done in the same write; `"state": "remove"` deletes an item that is no longer relevant | `knowledge-base` |
| I8 | drawing examples with "when to use" — suggestions, never templates | `guide-visuals` §9 |
| I12 | MCP tool `check_import(format, document)` — the app's import preview for every format, nothing written | the tool's own description |
| C2 | drawing only the chosen slice of a large world (tags) | `guide-world-map` §5b |
| L1 | layers: `episodes` (with `needs`, `introduces`), `worksheets`, `classSessions`, `media`; question keys `scope`, `owner`, `sigFigs`; checks `layer.*` | `knowledge-base`, section "Warstwy"; `guide-layers`; example `example-layers` |
