# The guide: what a good world is

*Guide `guide-good-world` for every AI agent that builds or improves a knowledge world in Recreatio/Cogita. State: 26 December 2026, evening. Read it before building or improving a world; the format guides give the exact syntax. The numbers I2 … I12 in the text name app features — the key is at the end.*

> **The model (the owner, 26 December 2026).** A world has **four basic structures**, and each has exactly one task.
> **Towers** hold the knowledge: a small piece of it with its question groups, won by answering, kept by knowing. Testing and repetition belong to the towers and to nothing else.
> **Paths** explain: one good teacher explains to one person exactly what one tower asks, and stops when it is explained.
> **Laboratories** let the learner solve a problem with material; the computer checks every task.
> **Stories** tell: they run through several towers, say what they need and what they introduce, and take any form (told, heard, watched, played). **A lesson is not a fifth structure:** it is a story played with a teacher.
> Everything is read from **one measure**: how well a question group is known.
>
> *What no longer holds since 26 December 2026 stands in 1.0b — read it when you know an older state of this guide, also one from the morning of that day.*

> **Four duties that are most often missed.** They hold for every new world and for every world that is renewed:
> 1. **A region has a short title and, beneath it, its question as the subtitle** (1.8).
> 2. **Every question carries `"time"` and `"difficulty"`.** 1 is an ordinary question: somebody who sees it for the first time understands and answers it in about 30 seconds (1.4).
> 3. **A tower is measured in minutes,** added up from these two numbers — never in the number of its questions (1.3). The minutes are for the builder only; no learner ever sees them (1.4).
> 4. **Something that helps quietly stands beside every question, slide, story step and scene** — a map, a graphic, a line of extra information — wherever it is possible, sensible, and gives nothing away (1.5).

> **Not finished yet: how stories and laboratories are built.** What this guide, `guide-stories` (part 12), `guide-layers`, `guide-workspaces` and `guide-kits` say about it is a general description; the syntax in them is valid. The real, full explanation of how a good story and a good laboratory are built is **in progress**. What to do until it is there: 1.7a.

## 1.0 How to use this guide

- **Precedence.** The owner's explicit instructions come first, then this guide; the format guides (`knowledge-base`, `guide-stories`, `guide-world-map`, `guide-schemes`, `guide-visuals`, `guide-generators`, `guide-parts`, `guide-workspaces`, `guide-kits`, `guide-space`) give the exact syntax; `guide-layers` says how episodes and laboratories sit on top of a world and how to migrate one. Where a format guide still describes something this guide calls a leftover (1.15) — class sessions, a teaching path per tower, a lesson planner, „Trenuj / Atakuj”, situations — this guide decides what is built; the format guide only gives the syntax of what is still built.
- **Ask before you plan** (1.0a). No plan, no tower and no file before the owner has answered.
- **Read before you build:** `get_import_format` for every format you use, `get_knowledge_setup` (including `settings.audience`), `get_feedback`, one imported world, and the library sources. Use a feature only if a format describes it as live; never invent syntax.
- **Data, not settings.** Never write coordinates, colours or heights into an import. The app computes them.

## 1.0a Ask the owner first

No world can be good without knowing for whom it is built and in what situation the learner comes. Before planning, ask the owner **in one short message, in his language**, and do not start before you have the answers. If he says "decide yourself", state your assumptions in the same message and go on with them.

1. **Who is the learner?** Age, level, learning by choice or because he must. (The main question.)
2. **What does he bring?** First contact, or does he already know the material (has read the book, attended the lessons) and needs order and revision?
3. **Does he have the source at hand** (the book, the textbook, the Bible), or must the world replace it?
4. **Alone, in a class with a teacher, or both?** (Decides which of the four kinds of story are built, 1.7.)
5. **What is it for?** Which exam or competition (when, stages, past papers), a school test, formation? What must he be able to do afterwards?
6. *(Optional)* **A deadline?** The default is knowledge that stays for good; a deadline changes order and tags, never quality.
7. **Which edition, translation or commentary is authoritative,** and may it be quoted?
8. **Scope:** what must be covered completely, what is only background?
9. **Level of detail:** what must be known exactly (dates, numbers, quotations, formulas), and what must be understood?
10. **What is one tower in this material** (a thought, a scene, a lesson), and in which orders should the learner be able to walk it (the order of the source, persons, topics — 1.2a), and is each region a chain or a set (1.8c)?
11. **Anything that deserves special attention?**
12. **Which stories** should run through the world, in which form (told, a podcast, a film, a game), and who may start them without knowing anything yet (1.7a)? Say at once that the guide does not describe yet in full how they are built.
13. **Anything else** the owner wants to add or ask?

When a world exists and only a few towers are added, most answers already stand in `settings.audience`: ask only what is missing.

Do **not** ask what happens after a mistake: that is fixed for every world (1.6).

**Store the answers.** They go into your builder's notes and into the world itself: the base setting `settings.audience` (a free text, at most 4,000 characters; Settings → „Dla kogo i w jakiej sytuacji”, or `"audience"` in the course's `settings`). `get_knowledge_setup` returns it, so an agent who improves the world later finds it first.

## 1.0b What no longer holds (26 December 2026)

The owner went through the whole guide and decided anew. Left what older worlds, older chats and older states of this guide say; right what holds now. The first five rows came in the evening of that day.

| Before | Now | Where |
|---|---|---|
| A tower has 8–12 question groups | a tower takes about 4–6 minutes to answer, added up from the `"time"` and `"difficulty"` of its questions; their number is a result, never a goal | 1.3 |
| `"time"` and `"difficulty"` left out on most questions, `"time"` only for long ones | both on **every** question, also when they are 1 | 1.4 |
| A region whose name is a question or a whole sentence, or a region without a question | a short title in `"name"`, the question as the subtitle in `"question"` | 1.8 |
| A region is always "a group that is built up together"; towers chained in the order of the source | two forms, decided region by region: a chain, or a set of towers side by side on a shared foundation — mostly the better one | 1.8c |
| A picture or a map "only where it helps" — in practice mostly none | a nudge is looked for at every question, slide, story step and scene; leaving it out is the exception and has a reason | 1.5 |
| The sentences about building stories and laboratories read as the complete rule | a general description; the full explanation is in progress | 1.7a |
| Three forms and a lesson form as a fourth | four basic structures: towers, paths, laboratories, stories; a lesson is a story played with a teacher | 1.2b, 1.7 |
| A tower is won in one run, or by "fresh" answers that count at least a day | one measure, knowness: a group is known from 10 % on; the arena, or enough groups known at the same moment | 1.3, 1.8a |
| A tower fades when single questions are due | it warns when all its groups are below 30 % and falls only when all are below 10 % | 1.8a |
| The placement test (`explore`, "Sprawdź, ile już umiesz") at the start of a world and before long chains | the arena, at any size: world, region, sub-region, tower | 1.8 |
| At most three slides in a row, then a question about exactly those slides | no number; the builder finds the rhythm of each path | 1.5, 1.6 |
| No choice at the start of a path; two ways "rarely" | a choice wherever it really gives something, also at the start; also several parts in free order | 1.6 |
| An introductory slide "Na tej drodze: …" with a list of topics | no table of contents; an introduction only when it tells something | 1.6 |
| A recap slide after three mistakes; a closing slide on every path | a short list to remember, only where it helps | 1.6 |
| Split a tower whose path has more than about 12 steps | the length of a path does not matter; the tower is measured in time | 1.3, 1.6 |
| Lessons with 5–12 steps and times | no numbers and no times; the teacher decides | 1.7 |
| Laboratories with 3–8 tasks, 20–60 minutes, the last one "alone" without help | about 12 tasks at most, help always, every task can be repeated for a higher level | 1.7a |
| The whole standard toolbox on every bench | only the tools the open tasks need | 1.7a |
| Who speaks is not written at all | no speaker line above the slide; in the text "Anna: …" is right | 1.5 |
| A kind of its own for characters („Postać") | none; the builder keeps a person's name and picture the same everywhere | 1.5 |
| Links to other worlds are only offers | real prerequisites, unless the learner cannot reach the other world | 1.8b |

## 1.1 What a good world does

A good world brings a learner as fast as possible, but safely, to knowledge that they did not have before: it reacts to what they answered, explains exactly what is missing, and moves on quickly once they understand. Above everything else, a world is many-dimensional, not a text (1.2a). Ten principles follow:

1. **Every tower is one step forward, of roughly equal size** — the size is measured in time (1.3). It is neither a trivial definition nor several new ideas at once.
2. **One path leads to one tower, always.** A path may also end at an outer fork that leads to several towers. A path never runs through several towers.
3. **A path explains what its tower asks, and nothing else.** Its length does not matter; every slide leads to a question group of the tower (1.6).
4. **Errors steer the way.** Every wrong answer leads to an explanation written for it; every frequent error has its own (1.6).
5. **Nothing is copied.** Each fact, question and explanation exists once and is linked wherever it is needed.
6. **The computer grades every question.** There is no self-assessment.
7. **The map stays readable.** Every slide and question belongs to a tower (except class questions, road slides, slides of a story and questions deliberately left in a laboratory), prerequisites are direct, and names are short.
8. **The towers are shared; a tower's path is for one learner.** A learner alone and a class with its teacher conquer the same towers. A class meets them through a story played with the teacher, never through a second path per tower (1.7).
9. **Every structure keeps its task** (1.2b). When one starts doing another's task, it is rebuilt as that other one. What an existing building block can do gets no second one.
10. **The more text, the worse it is read.** Everything that does not help goes. What helps is shown rather than described, quietly and beside the text (1.5, "Show it").

## 1.2 Building blocks

A new world consists of seven parts of the **base**; everything else is a layer over it and comes only when the base is good. Historia, Science and Pismo Święte are models of the **build**, not of every single path (1.14).

| Block | In the base | On the map | Purpose |
|---|---|---|---|
| World | one knowledge base with its own schema and `handle` | the whole map | one field that keeps growing |
| Settings | `settings`: `handle`, `worlds` (1.8b), `sources` (the libraries), `audience` (1.0a), `levelsSetup` (1.3), `implied` (1.8), `ranks` and `helpers` (1.8a), `mapHints` (regions, short names; never coordinates) | nothing | how the world is read and judged |
| Area (Dziedzina) | kind with `"structure": "up"` hierarchy | colour, not a border | orientation, placement by area |
| Region | `mapHints.regions`: a short title, its question as the subtitle, its towers or areas (1.8) | a land with a centre; regions nest | a chapter: question → towers → laboratory → answer |
| Tag | hierarchical label on towers (see 1.8) | filter, slice of the map | competition, stage, thread |
| Tower (Temat nauki) | one entry | pillar | one step; the only place where knowledge is tested and repeated |
| Block (rare) | field with `"part": "up"` | disc with towers on it | a large topic made of parts |
| Question | kind `question`, `about` = tower, with `time` and `difficulty` (1.4) | dot on the line | tests the tower; the card belongs to the question |
| Variant group | `"group": "<name>"` on questions of one step | nothing | variants of one step count as one unit (1.3) |
| Slide | slide kind; "wyjaśnia" = tower (empty for a road slide) | dot on the line | explains |
| Unit (Jednostka opowieści) | one per **path** (the name is old: it has nothing to do with stories), "Wymaga" = ticket | start and ticket of the line | what must be known before the path |
| Path (flow) | `flow` with `unit` and `"use": "self"` | line | the explanation that leads to one tower — the world's reference work |
| World map | one view `landscape` with `"style": "world"`; areas and `mapHints` order it | the map itself | where everything stands |
| Outer fork | `choice` whose branches lead to different towers | interchange node | choosing a direction |
| Deepening | `detour` to another path, also into another world (`@@handle:`) | loop at the line | "Do you want to know more?" |
| Story (episode) | episodes: `needs`, `introduces`; played through a flow with `"use": "episode"`, or segments, or one file with markers; media | a person who walks her route through the towers, with a speech bubble (one can talk to her) or a lock (she asks first, 1.7a); listed in their panels | the level above the paths: a story, podcast, film or played story through several towers (1.7a) |
| Lesson (a story with a teacher) | the story's flow played in teacher mode, or its own flow with `"use": "lesson"` (1.7) | seen only in teacher mode | the teacher plays the story with the class |
| Class question | kind `question`, `"use": "lesson"`, **no** `about` | dot on a lesson line | a vote or prediction in a lesson; never in a tower, never counted |
| Laboratory (worksheet) | `worksheets`: brief, resources, methods, tasks with `needs`, findings, deliverable; scenes from `kits` | a house the learner rebuilds | a problem the learner solves with material on the bench (1.7a, `guide-workspaces`) |
| Context-bound variant | question with `"scope": "narrative"` or `"worksheet"` and `"owner"`, in a group with a base member where the knowledge belongs to the world | nothing | the concrete case of a story or a laboratory; asked only in its owner (1.7a) |

**The base, part by part.** Every world has these seven: the settings; the schema; the towers; the questions; the slides; one unit and one path per tower; the world map.

**The schema: six kinds, the same names in every world** — „Temat nauki" (tower: `nazwa`, `cel`, `wymaga` with `"prerequisite": "up"`, areas, tags, sources), „Jednostka opowieści" (unit: `wymaga`, `tematy`), „Slajd opowieści" (slide: `tytul`, `tresc`, `wyjasnia`), the built-in kind `question` (shown as „Pytanie"), „Dziedzina" (area, `"structure": "up"`) and „Tag" (`"tag": "up"`). No own kinds for a story, a broadcast, a character or a speaker, and no fact kinds in a learning world (1.15).

**What a learning world does not use.** Card templates (templates), own revisions (revisions), collections, forms, anchors, looks, rules, values and own rewards belong to fact bases (for example a glossary base without towers). Historia, the newest world, uses none of them: learning, challenges and reviews come from the map and the question groups (1.8a). An own selection of questions — a set of calculation exercises, say — becomes a tower of its own that works as a tower (its path, key questions, conquest), not a collection with a revision on top.

Two links hold a world together:
- **"Wymaga"** (`"prerequisite": "up"`) holds only **direct** prerequisites and must have no cycles. It decides order, tower height, the discs under locked towers and tickets.
- **`about` / "wyjaśnia"** decides where a step stands on the map. Link every slide and every question to its tower.

## 1.2a A world is many-dimensional, not a text

**This is the most important property of a world.** A text has one order; a world splits the material into towers (one step each) and offers **several ways through the same towers**, even when the source is linear.

**Why it matters most in a large world:** the learner takes the shortest way from the knowledge he already has instead of walking from the beginning. Implied knowledge and the arena (1.8) serve the same end: what he already knows is credited, and he starts where his knowledge ends.

Build at least these dimensions over one set of towers:

1. **The order of the source, at several levels of detail.** Get to know the parts one after the other — first an overview, then the scenes, then the details of a scene, and so on. A world may have one, two, three or more levels of detail; the learner goes as deep as they want.
   - An **overview tower** that several scene towers build on ("Wymaga" points from the scenes to the overview).
   - **Blocks** (`"part": "up"`) when a large part has its own parts.
   - **Deeper paths** through `detour` (`optional: true`) for the details — the ladder of paths in 1.6.
2. **Threads across the order.** Get to know several scenes by following one line through them:
   - **a main character** ("Achilles from the quarrel to Priam's tent", "Peter in the Gospels") — a story (`episodes`, 1.7a) through the scenes where the person acts, and a tag for the person;
   - **a topic** that jumps through the source ("Rage in the Iliad") — a story or a tag, and **joining towers** that compare scenes ("Wymaga" names two scenes that do not build on each other).
   - Until the explanation of stories is ready (1.7a), a tag and joining towers are enough for a thread; `world.noThreads` is then no reason to build a story the owner did not ask for.
3. **Bridges** to other books and worlds (1.6) — the same scene seen from another source.

**Rules.**
- **Nothing is copied.** A thread does not retell the scenes; it links them and adds only what is new: the comparison, the development, the connecting question.
- **The order of the source stays one dimension among several** — neither the only one nor hidden.
- **Plan the dimensions before the towers.** List the levels of detail, the main characters and the topics first (intake question 10); then cut the towers so that each can stand on several ways (one scene = one tower, not one chapter = one tower when a chapter holds three scenes). Then decide for every region whether it is a chain or a set (1.8c): the order of the source alone never makes a prerequisite.
- **Check it.** `get_world_checks` reports `world.linear` (the towers form one line, like a text), `world.oneLevel` (no levels of detail), `world.noThreads` (no order across the source), and `world.dimensions` (info: what the world has, also how many of its regions are chains and how many are sets).

## 1.2b Four structures and their boundaries

Every structure has exactly one task. The last row says how to recognise that one has turned into another — then it is rebuilt as that other one. The lesson stands in the table only to show how it differs from the story it belongs to.

| | Tower | Path | Laboratory | Story | *Story with a teacher (lesson)* |
|---|---|---|---|---|---|
| Task | hold, test and keep one piece of knowledge | explain what one tower asks | solve a problem with material | tell through several towers | *play a story with the class* |
| Reach | itself, with direct prerequisites | exactly one tower | the towers it needs | several towers, with `needs` and `introduces` | *the towers of its story* |
| Course | question groups | explanations in a sensible order; a choice where it gives something | tasks in a graph | a narrative arc; branches allowed | *a question first, then the explanation; the teacher decides* |
| Questions | its question groups | to check the reading and to loosen it; help after every mistake | every task checked, its result kept as a finding | optional, as context-bound variants | *votes, understanding questions, exit questions* |
| What counts | knowness of its groups | the last contact (review clock), not winning its own tower | finished tasks; bound questions also for their groups | answers for their groups | *tower questions for each student, votes never* |
| Presentation | a scene only as a graded `interactive` question | where a graphic helps: one base graphic that builds up | a scene the learner builds | a presentation page: scenes, a camera, gates | *the same presentation, led by the teacher* |
| Has become another when … | it holds several new ideas (→ several towers) | it teaches more than one tower or tells instead of explaining (→ story) | the learner only watches (→ story) or is taught something new (→ path) | it works through every tower with exercise portions (→ path) or sets tasks with findings (→ laboratory) | *it starts with a lecture instead of a question* |

**Scenes: the teacher shows, the laboratory lets build.** The same scene can be shown in a story or a lesson and built by the learner in a laboratory, with fewer ready parts.

**The presentation module — where it belongs.** The app has two kinds of presentation:
- a **presentation page** (format `page`, `"mode": "presentation"`): a journey through scenes — the camera flies through space (`guide-space`), with gates and real questions of the base; it can run as the flow of a story in a knowledge base (`"look": "scenes"`, `"presentation": "<path>"`);
- a **base graphic** over several slides of a flow (`graphics`, `guide-stories` §8j): one drawing that builds up slide by slide — parts are added, moved or hidden, with a smooth change.

Use them so: **in a path**, when a graphic helps at all, the base graphic, which explains one thing step by step (at most two or three changes per slide); **in a story** the presentation page when the story is a journey, from the overview into the detail; **in a lesson** the same page, led by the teacher, with the vote as a gate; **in a tower** no presentation; **in a laboratory** no demonstration, but the bench. *State, 26 December 2026:* the module is built and may be used, but no world uses it yet, so there is no model world; the examples are `example-story-page` and `example-space-page`.

**A conversation as a comic.** When a dialogue is better seen than read, build it with this same module: figures (pictures or simple shapes), speech bubbles that appear one after another, somebody who comes in or leaves — each slide adds one thing to the same base graphic (`"add"`, `"change"`, `"motion"`). There is no comic slide and no comic block, and none is needed.

## 1.3 Towers

- **Size.** A tower is measured in **time**, never in the number of its questions. The only question is: how long does somebody need who answers this tower for the first time? Every question group counts once, with 30 seconds × `"time"` × `"difficulty"` (the mean of its variants; what the two numbers mean: 1.4). **A tower takes about 4 to 6 minutes.** These three towers have the same size:

  | Tower | Its groups | Time |
  |---|---|---|
  | Names and dates, short questions | 14 groups with `time` 0.6, `difficulty` 1 | 14 × 0.6 × 30 s = about 4 minutes |
  | Ordinary questions | 10 groups with 1 and 1 | 10 × 30 s = 5 minutes |
  | Physics with calculations | 2 groups with 1 and 1, 3 groups with `time` 2.5 and `difficulty` 1.2 | (2 + 3 × 2.5 × 1.2) × 30 s = 5.5 minutes |

  - **Never add or drop a question to reach a number,** neither 12 nor 10 nor 6. First write what the one step needs, then estimate the two numbers, then add up.
  - **Clearly longer than 6 minutes:** the tower usually holds several steps — split it. **Clearly shorter than 4:** look whether it is only half a step that belongs to its neighbour; a small but complete step may stay.
  - The path does not count, and its length does not matter (1.6). More variants of a step do not make a tower longer, because they are one group (below).
  - `get_world_checks` reports `tower.longConquest` above 6 minutes. It counts a question without the two numbers as 30 seconds, so its answer is only as good as your numbers.
- **Variant groups** (`"group": "<name>"` on the question). The question on the path, its easier check after a mistake and the spare variants of the same step form one group, usually 2–4 questions; name it after tower and step (`"newton2/a"`). Questions with the same `"group"` share one computed state (the latest answer to any variant decides; intervals run from the group's last answer) and count as **one unit** in reviews, due counts, a tower's conquest and its level percentages; a review or conquest shows the variant known least, while a flow step still asks exactly the question it names. Group only what tests the same step and has the same `about`; all rules, warnings and a complete example: the `knowledge-base` format, section "Grupy wariantów (2026-12-06)".
- **A group asks one thing in several ways.** Where possible, three or four really different ones: a choice, a picture, an example from life, a calculation, a "why". **The measure: whoever has understood it once can answer them all; whoever has learned one by heart cannot.** Not a group: "Where was the last battle?", "Who commanded at Kock?", "Did Warsaw fall before Kock?" — three facts, and the second gives away the first. Those are three groups.
- **`fact` and `share`** are not for variants: they make questions that ask overlapping parts (pairs, sentences, gaps) share those parts, and they copy each answer into the other cards. They do not make a review or a conquest shorter, because each question still counts as a group of its own (`tower.longConquest`); only in the arena do two questions with the same fact share one dot. Use `group` for variants of one step.
- **Questions.**
  - 1–2 key questions (`"core": true`).
  - **No class questions.** A tower holds only what every learner must answer alone, in self-study, in reviews and in the levels. Votes, predictions and opinions of a class live in a lesson (1.7).
  - Vary the question forms.
- **Winning a tower.** One measure decides: **knowness** (`knowness.ts`). A group is **known** from 10 % on. There are two ways:
  1. **In the arena:** its Guardian gives way when all his dots are green (1.8a).
  2. **Anywhere else:** as soon as, at any moment, enough groups are known at the same time — in reviews, in stories, in laboratories, on the path of another tower — the tower is won by itself. Cogita remembers only that and when the learner knew something, not how.

  Answers on the tower's **own path** never win it, because the information stood right before the question; they only record the last contact and so move the review.
- **Levels.** Two in every new world, in `levelsSetup`: 75 % of the groups (`"attempts": "any"`) and 90 % (`"attempts": "one"`), with `openAt: 1`. Everything right at the first attempt gives the distinction "Mistrzowsko". A world with another setting (for example 75/85/95 %) keeps it until the owner decides.
- **Keeping a tower** (1.8a): it warns when all its groups are below 30 %, and it falls only when all are below 10 %. One well-known group holds it.
- **No mock tests and no own revisions.** Do not build a "mock test" revision or tower: conquering a tower is the test, and the map challenges and repeats by itself (1.8a).
- **Spiral.** A topic may have several towers above each other: everyday, precise, orders of magnitude (field "Stopień dokładności" in Fizyka).
- **Subjects that start with calculation** first get towers without formulas, starting from an everyday experience (the seesaw); the question asks why it happens or what changes, never about the experience itself.

## 1.4 Questions

**Graded by the computer only.**
- Avoid `form: "flash"` (self-assessed) as far as at all possible. Use `one`, `many`, `truefalse`, `match`, `order`, `build`, `number` (with `unit`/`quantity`), `date`, `gap`, `text` with accepted answers, `point`, `code`, `interactive`, the reading tasks on a Library passage `lines`, `label`, `span` (the passage by `work` + `locator`, never copied), and generated questions (`params`; the names `i`, `it` and `this` are reserved — `guide-generators`).
- Typed answers (`text`, `gap`) list every accepted form: inflections, digits, forms without Polish diacritics. The first form is the canonical one.
- A gap has one blank; every accepted form stands in the gap itself, in the syntax of the `knowledge-base` format. Avoid gaps whose answer has real synonyms; if that cannot be avoided, accept the synonyms. In a gap with choices, never put a synonym of the answer among the wrong options.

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

**Time and difficulty on every question — a must.** Every question carries two decimal numbers from 0.2 to 10, `"time"` and `"difficulty"`, also when both are 1: then one sees that the question was weighed and not forgotten. The learner never sees either number; do not write them, or words like "hard question", into the prompt.
- **`"time"` — how long it takes.** 1 is an ordinary question: somebody who sees it **for the first time** needs about **30 seconds** to read it, understand it and answer. A longer question gets the multiple. Estimate the seconds and divide by 30: 15 seconds are 0.5, 45 seconds 1.5, two minutes 4. Everything the learner has to do counts: reading the options, a passage or a map, calculating, writing.
- **`"difficulty"` — how hard the answer is to find** for the learner in `settings.audience` who has just walked the path. 1 is ordinary; 0.7–0.9 means that he only recognises something; 1.3–1.5 means several steps of thought, a trap, or two things from different places to join; 2 and more is only for the few hardest.
- **Keep the two apart.** Long but simple raises only `"time"`, short but tricky only `"difficulty"`.

**Calculator on every question that asks for a number — a must; mode only where something is calculated.** First decide which kind of number it is:

- **A known amount** — how old somebody was, in which year, how many there were: the learner knows it or does not, there is nothing to calculate. Write `"calculator": false` and **no `"mode"`**. "In your head" beside "How old was Abraham?" would only confuse.
- **A number to be worked out:** write `"calculator"` (`true`, `false` or a key set, guide-kits 13.8) and `"mode"`, which says how it is meant: `"mental"` (calculated in the head), `"estimate"` (a rough value is enough; give the question a `"tolerance"` that fits) or `"calculator"`. The learner sees it as a quiet word beside the field and knows what is expected before he begins. With `"estimate"` and `"mental"` belongs `"calculator": false`: then there is no calculator button.

| Question | `time` | `difficulty` |
|---|---|---|
| True or false, one sentence | 0.5 | 0.8 |
| One of four, short options | 1 | 1 |
| One of four, every option a long sentence | 1.5 | 1 |
| One of four, short, but two towers have to be joined | 1 | 1.5 |
| Match six pairs | 2 | 1 |
| A calculation in one step, the result typed | 2 | 1 |
| Read a passage of about 150 words and mark the place | 3 | 1.2 |
| A calculation in three steps | 4 | 1.4 |

- **Most questions lie near 1,** because when everything is hard, nothing is. But a tower in which every question has exactly the same two numbers was probably not weighed.
- **Variants of a group** each have their own numbers. When they lie far apart (1 and 3), they hardly test the same step (1.3).
- **What the numbers do:** they give the size of the tower (1.3), multiply the usual points of a right answer, and `"time"` multiplies the clocks of a live contest. They never press the learner (1.8a) and never change what counts as known.
- **The minutes stay in the background.** The learner sees them nowhere: not on the map, not at a tower, not at a question. So do not write them anywhere he reads either — no "about 5 minutes" in a name, a slide, a prompt or a story.
- **Check them in the pilot** (1.9): where the owner needed clearly longer than the number says, the number or the question is wrong.

**One question with everything it needs.** The map shows where Troy lay, although the question asks for a person, and it gives nothing away. The prompt names the book and the scene, so that the question stands alone in a review.

```json
{"ref": "@iliada/q/hektor-zona", "kinds": ["question"], "data": {
  "form": "one",
  "prompt": "W szóstej pieśni „Iliady” Hektor, zanim wróci do walki, żegna się przy Bramie Skajskiej z żoną i małym synem. Jak ma na imię jego żona?",
  "map": "view: 39.6, 26.0 @ 6\npin: 39.957, 26.239 Troja, dziś w Turcji",
  "options": ["Andromacha", "Helena", "Hekabe", "Briseida"],
  "correct": [0],
  "feedback": [
    "Tak. Andromacha prosi go, żeby został na murach; Hektor odpowiada, że wstydziłby się wtedy przed Trojanami.",
    "Helena jest żoną Menelaosa; do Troi przywiózł ją Parys, brat Hektora.",
    "Hekabe to matka Hektora; to ona chce mu przynieść wina, żeby odpoczął.",
    "Briseida jest branką Achillesa; o nią wybucha spór na początku „Iliady”."],
  "about": ["@iliada/hektor-i-andromacha"], "explain": ["@iliada/s/pozegnanie-1"], "group": "hektor-i-andromacha/zona",
  "time": 1, "difficulty": 0.8}}
```

**Options.**
- Wrong options are credible: same field and register, often a real fact from elsewhere, never silly; a separate claim, not the correct one with an error pasted in.
- The correct option is the longest in at most 3 of 10 choice questions (`tower.longestCorrect`). For learners its position does not matter: the app shuffles the options of every choice question.
- Three more rules per tower, also in `get_world_checks`: the correct option is the only shortest in at most 3 of 10 choice questions (`tower.shortestCorrect`); the options of a question stay within 40 % of their mean length, except in at most 3 of 10 questions (`tower.lengthSpread`); and from 8 choice questions on, no stored place holds the correct option in more than 45 % (`tower.positionSkew` — learners see the options shuffled, but the stored order shows the author's habit and is what exports and other tools read).
- Every wrong option that stands for a typical thinking error gets a tag (`tags`). Tags are short, lower-case and hyphenated, and they name the error, not the option (`myli-narratora-z-autorem`).

**The pupil who combines well.** Imagine a clever pupil who knows nothing of the subject but reads the question like a riddle. He must not find the answer. He looks for these traces:
- **Extras in the options.** "Where was the last battle of the campaign?" with a date in every option: he takes the latest date. An option holds only the answer; dates, places and reasons go into the feedback.
- **The most frequent parts, the centre.** "Hans Frank; Kraków" / "Hans Frank; Warszawa" / "Albert Forster; Kraków" / "Artur Greiser; Kraków": he counts. Or 0.2 / 0.02 / 0.4: only 0.2 shares something with both others. **One question asks one thing,** and the right option is never the centre of variations of itself.
- **Numbers.** Let the learner type them (`number`) wherever possible. If it must be a choice, every wrong number comes from its own real mistake, and no digit or power of ten points at the right one.
- **How many are right.** In `many` the number of right options changes without a pattern, from none to all. Three of five every time is a pattern.
- **Absolute words** ("always", "only", "never"), a mirrored denial of the right option, verse numbers in the options, words of the question repeated in the right one, the longest or the shortest.
- **The neighbour question.** One question names in its text what the other asks. Read all questions of a tower together.

**No wrong option may be true for a kind reader.** "The commanders understood the order differently" (right) and "The order was unclear" (wrong) say nearly the same: whoever understood it is punished.

**Say who claims it.** Whoever is to judge a statement learns who makes it and when. Quotation marks stand only round exact words with their author; a sentence you wrote yourself is introduced as a claim to judge ("Twierdzenie do oceny: …") — also where finding the author is the task.

**Disputed readings** always name whose reading is asked: "How does the Catholic Church understand this passage?", "What does Augustine say about it?" — never "What does it mean?" with one right answer (Mt 19:9, the millennium).

**The blind test.** Before delivery a model that has not seen the tower plays this pupil: it gets **all** questions of a tower at once, with their options and pictures but without slides, answers, and says **why** it chose. What it answers from the wording is rewritten or deleted; what it knows from general education does not count against the question. New towers always; old worlds step by step, beginning with the towers most used.

**Long lists instead of one fixed question.** Where a thing has many examples (Bosko's dreams, the signs of an acid), write one `many` with up to about ten statements and `"show"` of at most five: each time others appear, every statement is counted by itself, and only what is not known yet comes back. Nobody can learn "the second and the fourth" by heart.

**Lifetime.** A question that is still the same question keeps its `ref`, because learners' history hangs on it. A rewritten question gets a new `ref`, and the old one is removed explicitly. **When a question changes its form under the same `ref`,** delete the fields of the old form with `null` (1.9, 6): an import only adds, and leftovers of the old form stay in the entry.

**A question that contains another: `"covers"` (24 December 2026).** `"covers": ["@question", …]` names the easier questions that a right answer to this question already contains. A right answer then counts for them too (the Guardian of Knowledge of their tower no longer asks them), but they come up for review earlier than a question answered itself; a wrong answer takes nothing away. Write it only when a right answer is impossible without knowing the other: "Jak Józef jest spokrewniony z Abrahamem?" contains "Kto jest ojcem Izaaka?"; "Ile to 12 · 15?" does not contain "Ile to 12 · 10?". Never because towers depend on each other (that is `needs` / the prerequisite fields), never for two questions about the same fact (a shared `"fact"` already counts them as one). Only questions, never the question itself, no circles; name the nearest easier question — the app follows the chain. Import warnings and `preview.covers` in `get_world_checks`; `question.noCovers` (info) says that a world has none yet. Details: `guide-parts` §3a.
- **Write covers together with the question.** Whoever writes a question that joins several things (a relation, a cause, a comparison) asks at once which easier questions it contains. Without covers a learner who already knows the subject is asked every single question; with it he shows much with few answers. In an existing world start with the key questions (`"core": true`) and the joining towers.
- **Which key says what about two questions or towers.** They are easily mixed up:

| You want to say | Key | What it does |
|---|---|---|
| "This is the same step in other words." | `group` | one unit: one is asked, the answer counts for all |
| "Both ask parts of the same fact." | `fact`, `share` | they share those parts; one dot in the arena |
| "Who can answer this, can answer the easier one." | `covers` | a right answer is evidence for the easier one too, also in another tower |
| "Learn that tower first." | "Wymaga" (prerequisite) | order, height, tickets; never evidence |
| "Who works at the top need not repeat the basics so often." | `settings.implied` (1.8) | spares reviews; wins no tower |

## 1.5 Slides and text

- **One thought per slide.** A task or explanation slide is short: usually 1–4 sentences, short sentences and concrete nouns. A slide that tells a story or discusses a text may be clearly longer if it stays understandable and is not overloaded. The measure is whether it holds the learner. (`slide.long` is only a hint, info.)
- **Stories are told, not summarised.** The brevity rules of this guide (one thought, short main way, short overviews) are for explanations and tasks. A legend, an event or a scene is told: who, where, what happened, what was said, how it ended — usually 80–200 words, split over two or three slides when it is longer. A one-sentence summary of a story ("Nicholas secretly gave three girls a dowry") is a defect, not brevity. Good: "A ruined man in Patara could not give his three daughters a dowry, and without one they had no future. One night Nicholas threw a bag of gold through his window and left unseen. He came back for the second daughter. The third time the father ran out after him and caught him; Nicholas asked him to tell no one."
- **What a story invents, it says.** A narrator, a companion, a conversation nobody recorded may be invented; the facts, persons and quotations of the source may not. Say once, at the beginning or in "Dla dociekliwych", what is invented. Questions ask only what is true outside the story.
- **Find the rhythm.** There is no number of slides after which a question must come. A question on a path has two tasks: to check that one reads carefully and understands, and to loosen the reading. Ten slides without a question are tiring; slide, question, slide, question is only copying. The best question joins something from several slides instead of asking for the last sentence. The builder thinks it over for each path. Never a block of questions at the end (1.6).
- **Anchor first.** Start with 3–5 landmarks and add 2–3 things at a time. Give the full list or order only at the end. Leaving out a detail is better than burying the learner.
- **An entry specific to the subject,** not one template for every topic: each book or field has its own key (Mateusz through five speeches, Łukasz through the journey); the plan and the towers grow out of it.
- **One line, without hesitation.** Do not write "nie jest pewne" or "komentarz nie rozstrzyga". Choose the best-founded reading and tell it consistently. Where serious sources really disagree, do not state one side as a `fact`: say only what both support, without hedging, and put the dispute on one slide "Dla dociekliwych" at the end. Never ask a disputed point as a question with one right answer.
- **Concrete and relational.** Join every precise term to an everyday picture and say what it changes between the people or things involved.
- **Read as the learner.** Before delivering, read every slide as the learner stored in `settings.audience` (age, what he brings). Every word this learner might not know — in a religious subject for learners without religious background: council, cult, relics, hagiography, archimandrite — is explained at its first use or replaced.
- **Terms.** Explain a difficult term at its first use, in the same tower or in a required tower. A term that is itself a concept gets its own tower. "Pamiętasz", "znasz już" and "jak wiesz" are allowed only when the knowledge is in the prerequisite chain. Keep one register for the audience (1.0a). Cut asides that add nothing.
- **Who speaks.** No line above the slide that says who is speaking now, and no `"speaker"` on a step. In a conversation the text itself says it with a colon ("Anna: …"). Quotations keep their author. There is no kind for characters: the builder makes sure that a person has the same name and the same picture everywhere.
- **No meta-text.** Not "kliknij dalej", "to już nie cytat, lecz ćwiczenie", "wspólny mianownik" or "trzymaj się tego, co mówią źródła". Also not "Ta wieża czeka teraz na zdobycie: jej pytania wrócą w powtórkach" or "Opowieść, a w niej pytania; po błędzie wyjaśnienie": how the app works is not the learner's subject.
- **Comparisons.** Never list parallels such as "X — Y; A — B" without context. Each comparison gets its background (who, what situation), the exact quote, and one sentence on what the two sides share.
- **Sources.**
  - Use sources whenever they exist. Working without sources needs the owner's explicit instruction.
  - Work from the full text in the library (`read_text`); study guides are a second source only.
  - Quote only what you have read, exactly, and never from memory. Do not inflect words inside quotation marks; rebuild the sentence around the quote.
  - Cite as a library citation with the exact place wherever possible: `[@key, locator]` ("J 21,15-17", "s. 45", "nr 24"). At most one short quoted sentence per slide, attributed to the right author. **Exception: reading.** A text in the public domain that the learner is to read (a poem, a psalm) is shown whole, from the Library by `work` and `locator`, never copied.
  - Mark your own interpretations ("tych porównań nie ma w źródłach — robimy je sami").
  - **Two independent sources** for every date, number and disputed claim. When they disagree, use a wording both support ("according to the oldest Life …", "in the 9th century at the latest"); the dispute itself belongs in "Dla dociekliwych". One website is never enough.
  - **Web sources that are not in the Library** are footnotes, never a "Źródło: …" paragraph: `[^1]` in the text and `[^1]: Publisher, [Title](https://…), year.` at the end of the slide. Library works stay library citations `[@key, locator]`.
- **Original languages.** Write the original first and the transliteration in italics after it: ἀποκάλυψις (*apokalypsis*). Check Greek against a dictionary of NT and LXX forms. Write Hebrew with consonants only.
- **Literature.** A reading tower tells nothing that comes later in the book.
- **Show it — nudging.** A nudge is something small beside the text that helps without being asked for: a map, a graphic, a picture, or one quiet line of extra information. It describes what is given, puts it into place, time or size, or adds something good to know. Nobody has to look at it, and no question asks it. But whoever sees it understands faster and remembers it by itself: "I drove past there."
  - **It is a duty to look for one** — at every question, every slide, every step of a story and every scene of a presentation, also where the text does not ask for it. **Where a nudge is possible and sensible, it goes in.** Leaving it out is the exception, and the reason stands in your builder's notes: it would only repeat the sentence, it would give something away, or there is nothing true to show.

  | What is given | What can stand beside it |
  |---|---|
  | a place, a way, a battle, a birthplace | a map — also when the question asks who commanded |
  | a person | half a line saying who that was; the years of life; a picture |
  | a date, an age | a short timeline: what else happened then |
  | a number | a comparison ("as heavy as a small car"), a chart |
  | a substance, a device, a part of the body | its molecule, its circuit, a sketch |
  | an order, a cause, a family | a small diagram or a tree |
  | a foreign or old word | the original, how it is said, what it literally means |

  | Where | Map or graphic | Quiet line |
  |---|---|---|
  | Question, before the answer | `"map"`, `"drawing"`, `"optionDrawings"`, or a block (`map`, `chart`, `timeline`, `diagram`, `tree`, a table) in the `"prompt"` | half a sentence in the prompt itself. Footnotes and links are not shown in a prompt |
  | Question, after the answer | the same blocks in `"explanation"` | a sentence, a footnote, a link |
  | Slide | a block, a `"drawing"` on the step, a base graphic, a place to tap | a footnote, a last line in grey, a part to unfold |
  | Story, lesson, presentation | as on a slide; a small picture at the edge of the scene | as on a slide |

  How the quiet ones are written: a footnote `^[one short sentence]`; a grey line `[one short sentence]{.gray}` (grey always means "extra"); a place that opens a map when it is tapped `[[Kock|map:51.6417,22.4417]]`; a part to unfold with `::: details Title` on its own line, the text, and `:::` on its own line.

  - **Quiet means quiet.** One nudge at a question or a slide, seldom two; small, beside or below; one short line, never a second text. Everything is understandable without it. What the learner *must* look at is no nudge but the subject itself: then the text says where to look.
  - **It never gives away what must not be known yet:**
    - the answer to this question or to another question of the tower — the pupil who combines well (1.4) also reads the pins, the labels, the caption and where the map is centred;
    - in a story, what comes later: the end, the guilty one, the place it leads to;
    - in a lesson, the result before the vote; in a reading tower, what comes later in the book.
  - **The test:** cover the text and look only at the nudge. Can one answer the question, or guess how the story goes on? Then the nudge comes later: into the `"explanation"`, onto the help slide, into the step where it is known anyway. Or ask the place itself (`point`).
  - **The same thing always has the same picture** on the path, in the question and in the review. Only seeing it again fixes it.
- **A map wherever a slide explains position, border, way or front.** The map carries the explanation, the text says only what to look at. Build a sequence up on the same map (first the line on the Vistula, then its shift; then the annexed lands; then the rest). The map shows today's borders: draw historical ones as `line` or `region` with coordinates checked in a source.
- **Drawings** where they explain (chart, diagram, tree, timeline, `animation`/`drawing` for forces, motion, rays, circuits), always with words that say the same thing; the MCP examples (I8) are suggestions, never templates.
- **Drawings that move** (`"drawing"` with `"vars"`, `"controls"`, `"sim"` on a `show` step; details and examples: `guide-visuals` §9a–9b).
  - **When:** only where seeing or doing shows what words cannot — motion, how one quantity depends on another, an arrangement in space. Where it would repeat a sentence, leave it out. No number per path: the material decides, slide by slide.
  - **Which role** (choose per step from the story of the path, note the reason in your builder notes): *observation first* (before the explanation, one task saying what to watch; strong for a visible, slightly surprising phenomenon, weak without a clear task); *leading forward* (a goal that moves the learner on and may count like a question; strong for skills — set, balance, build — but needs help after a failed attempt and costs time); *confirmation after the explanation* (safe but weakest, easily skipped; for abstract ideas); *depiction only* (sparingly, no controls, nothing that carries content alone). "Predict first, then see" (`"predict": true`) strengthens the first two where there is really something to predict.
  - **How:** one drawing shows one thing, with two or three controls at most. Phone first: a drawing the learner operates gets its own short slide (one or two sentences: what to do, what to watch), the reasoning comes on the next slide. Choose numbers so that different quantities never show the same value. A value appears once (a label or a readout, not both). Check every drawing at the start values and at both ends of every slider with the layout check of `guide-visuals` §9b; what you did not check, report as not seen. `"alt"` and the slide's words still say what the drawing shows.
  - **Pictures in questions** (2026-12-10): a question that describes arrows, directions, angles, a circuit, a lever or rays in words gets the picture instead — `"drawing"` on any form but `interactive` (drawn above the prompt on every card, full screen on request, never graded), `"optionDrawings"` for `one`/`many` (one picture per option, still, 2 × 2 on a phone; the option keeps a short caption). With `"params"` the picture reads the drawn values by name, so a generated question draws its own numbers. Never write the asked value as a label of the picture (the import warns). Format and examples: `knowledge-base`, "PICTURES IN QUESTIONS"; a complete `interactive` question right after it. Check each with `check_drawing` (`{"question": …}`).
  - **Maps** (```` ```map ````, question key `"map"`): never names that give the answer away.
- **Formatting.** Use the format's own markup: paragraphs, `> ` quotes with `> — Author`, `[^1]` footnotes (`[^1]: …` at the end of the slide; the inline form `^[…]` means the same — use one form per world), `[[words|@entry]]` links, and colour `[words]{.red}` used sparingly and always for the same role.

## 1.6 Paths and branching

**Shape.**
- Home → road → tower → road → tower. Every path ends at its tower or at an outer fork.
- Exactly one start and one end. Every step is reachable, and every question has both `right` and `wrong` edges.
- Use stable step `id`s (for example `s<key>`) so that learners' positions survive re-imports.
- A road slide (no tower) belongs to the way onward.

**A path is the world's reference work.** It is written like a good teacher who explains to one person, calmly and in the order that makes the thing clear. It is the lowest level of the world: whoever wants to know how something works walks or opens the path. It does not test and does not repeat — the tower does (1.3).

**What stands on a path.** Exactly the information its tower asks, and how these things hang together; a little context where it is needed, no additional slides. (A quiet nudge beside a slide, 1.5, is no additional slide: it belongs there.) **Test every slide: which question group of the tower needs it?** None — then the slide is superfluous, or a question is missing. The length does not matter: a path may have a hundred slides if they lead to these groups.

**The beginning.** A path starts with the thing itself, tied to what the learner already knows. No table of contents ("Na tej drodze: …" with a list of topics), no "Ruszamy?", no choice with one possibility. An introduction is right when it **tells** something the rest needs: who listens to the parable, and why it is told. Who already knows goes to the arena; `skipWhen` shortens the way for him without asking (`"skipWhen": {"type": "knowness", "of": "@topic", "band": "learned"}` on a main slide).

**Choices — wherever they really give something,** also at the very beginning. Two kinds:
- **Choose a way:** different pictures for the same thing. "How shall I explain electric current to you: as a motorway or as flowing water?" The learner goes one way; the ways rejoin and lead to the same questions. Every picture is true only up to a point: each way says where its picture ends (water runs out of an open pipe, current does not run out of an open cable). `choice` with `of` and `hold`.
- **Choose the order:** an introduction, then several equal parts, then what joins them. "With whom do you want to begin: the younger son, the father, the elder son?" The learner goes **all** parts, in his order. `chapters` with `chapterEnd` and the exit `done`. No part may need another one.
- **Empty choices** do not exist: short or long, easy or hard, "I know it / explain it to me", one possibility. `get_world_checks` notes every fork (`path.roads`, info; `should` above three options): keep it where you can say what it gives.

**The end.** A path ends when the thing is explained. **A list to remember** — two to four points, "this is what matters" — stands at the end only where the path held much around the essential. If it is clear anyway, leave it out. Never something new, never the path told again. **No closing block, no summary quiz, no `review` step, no question asked again** — neither itself nor another variant of its group. `get_world_checks`: `path.repeatsAtEnd`.

**Roads, the common part and finishing a path** (how the app decides; `mountain.ts`).
- **A road** is one way from `start` to an end. Roads are decided **only at `choice` steps** — one road per option (an option that returns to the same choice is a detour, not a road). Exits of a question (`right`, `wrong`, `wrong:<tag>`, `partial` …), conditions and `skipWhen` do **not** create roads: their branches belong to the road they are on.
- **The common part** = the steps that lie on every road. A step is in it when every option of every choice before it leads to it (on a path with one way: all of them, except help).
- **A path is finished** with the common part: every question there known (or the learner went through to an end and reached the goals). Questions on one road never block it.
- **What an answer on a path counts for:** the learner's history, the last contact and so the next review — also the check question after a help slide. Not for winning the path's own tower (1.3); for other towers it counts. The warning „Pytanie … leży tylko na niektórych drogach" appears only for a question on some roads that is neither about the path's tower nor marked `"optional": true` (or `"predict": true`).

**Two kinds of branching.**

| | Inner branching | Outer fork |
|---|---|---|
| Where | inside a path | a place on the map |
| Branches | rejoin; same target tower | lead to different towers |
| For | help after errors, different pictures for the same thing, parts in free order, skipping what is known | choosing a direction |
| How | `choice` with `of` and `hold`, `onWrong`, `wrong:<tag>`, `partial`, `rightOnRetry`, `onRight.skip`, `skipWhen`, `chapters` | `choice` with `of` (describing slide) and `hint` per option; `condition` as ticket |
| Map | small loop at the tower; help never counts | interchange with branches |

**Help after a mistake** — the same standard for every world, not a question for the owner. In most current worlds the right and the wrong answer lead to the same next step; that is the largest defect.
- **Every wrong answer leads to a slide that explains,** written for that purpose (`h1`, `h2` …, `"remedial": true` when it is its own step): never a slide of the main path and never the same sentences again.
- **It explains the specific error** wherever possible: one help slide per frequent error tag (`"onWrong": {"byTag": {"<tag>": ["@help"]}}`) with a general help slide as the fallback (`"onWrong": {"show": ["@help"]}`). This costs work and is the best form; start with the core questions and the most frequent tags.
- **It really explains, above all why.** Help does not list the facts again, it gives the reason that joins them; for this it may be about half as long again as the slide it helps. Not: "Remember the dates: 28/29 September, 8 October, 12 October." But: "First Germany and the USSR had to settle who gets what; only then could Hitler decide about his part: the west was annexed, and what was left became the General Government." Other good ways: the worked steps, a picture, the counter-example that shows why the wrong idea fails. The reason comes from the slide's source, not from a guess.
- **It is enough by itself.** The learner may skip the check question after it.
- **It does not infantilise:** no consolation formulas, no praise, no diminutives, no baby steps for what was not the error. It speaks to a capable learner.
- **Then, where useful, one easier helping question** (`"onWrong": {"check": "@easier"}`, a variant of the same group, 1.3), then on (`"then": "continue"`). No return to the source, no asking the same question again (`"then": "retry"` only where the owner asks for it).
- **Checks:** `path.wrongSameAsRight` (a question whose `wrong` reaches the same step as `right`, without help), `mistakeTag.noHelp` (error tags that no help answers), `path.helpRepeatsMain` (help that shows a slide of the main path; the import also warns `repeatsMain`). Link help slides to the tower of the question, or the import warns.

**The adaptive core of every path** (the pattern is `example-adaptive`):
1. Text, question, and on a wrong answer the help above. If an understanding question is answered correctly, `onRight.skip` may drop basic slides.
2. For `many`, `match` and `order`: `partialAt: 0.5` with a `partial` edge to a help step (`remedial: true`).
3. Then the path is over; the tower tests and repeats.

**Explanation forms, not copies.**
- Do not build three complete copies of a path for children, school and adults.
- Another explanation may also be offered **where a difficulty appears**, after a wrong answer: `wrong:<tag>` → a `choice` with `of` and `hint`, whose branches are help steps (`remedial: true`) that rejoin. Name each form by what the learner gets: "Z przykładem", "Krok po kroku", "Krótko". All forms use the same facts and questions.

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

**Changing a path while learners are on it.** Keep the step `id`s of what stays. Before you remove a step on which a learner may stand (an opening choice, a closing block), make sure that the way before it leads to the next step that stays, and say in the report which steps are gone; the app then puts him on the first step he has not seen. Class views with their own lists of steps are corrected in the same file.

**Experiments** that are shown belong to a story or a lesson; experiments the learner builds are a laboratory (1.2b). No compulsory "try it yourself" in every tower.

## 1.7 Self-study and teaching: one story, alone or with a teacher

A story and a lesson have the same task: they introduce a topic so that it becomes known. A lesson is therefore **a story played with a teacher** — the same building blocks (slides, sound, pictures, questions), arranged for a class. The towers and their paths stay shared and unchanged.

**Four kinds of story — say for each one which it is:**
1. **Alone only:** `"use": "self"` at the top of its flow.
2. **The same story alone or together:** no `"use"`; the teacher leads it unchanged (the Christmas card of Historia). Single steps that belong to one form only carry `"use"` themselves.
3. **One story in two versions:** two flows through the same towers, one `"use": "self"`, one `"use": "lesson"` — the second built very differently (votes first, group work, an experiment, a discussion) from the same slides, sound and questions. It need not use them all, and its order may differ. Name the story in the title of both; the app has no key yet that binds the two.
4. **With a teacher only:** `"use": "lesson"`. It is an episode like every other, with `needs` and `introduces`.

Without teacher mode a learner never sees a lesson-only story, and a story for both plays alone **without asking**. Teacher mode ("Prowadzę") is switched on in the ☰ menu of the world (teacher or administrator role in the class area).

| | Alone | With a teacher |
|---|---|---|
| Who | one learner on their own | the teacher leads; the class follows on the big screen and on its devices |
| Tower paths | `"use": "self"` on every path; a learner alone needs it to reach the tower | never shown and never reused as a lesson |
| Order | as the story tells it | a question first (a vote), then explain the errors the class showed |
| Answers count | yes, for their groups | class questions never count; tower questions count for each student |

**The teacher decides.** A lesson is a way of explaining things of the world, not a time plan: no number of steps, no minutes. He may leave steps out, go back, stop halfway and go on there next time. Nothing in it is compulsory; so build every step so that the next one also works when it was skipped, wherever that is possible.

**Two sides of every step.** What the class sees: the slide, picture or sound of the story, the vote, the tower question each answers alone, a group task or a phase of a laboratory. What only the teacher sees: what he can say, which answers to expect, the typical misconceptions and how to meet each, background and sources. Nothing of the teacher's side reaches the class. They stand in the `"config"` of the step, or at the top of the flow beside `"name"` for the whole lesson: `"teacher": {"say": "…", "expect": ["…"], "misconceptions": [{"when": "…", "meet": "…"}], "background": "…", "sources": ["@book", "my own notes"]}`. `"teacher": "text"` is short for `"say"`; every part may be left out, and Markdown works. The teacher sees them on the desk that leads the lesson, in the preparation and on the printed sheet. They are hidden, not sealed apart: nothing personal and no secret belongs there. Put nothing on a slide that the class must not see.

**A rhythm that has proved itself** (`guide-stories` §8h) — a suggestion, not a duty:
1. **Start:** as much of the situation as the class needs to have an opinion, without the answer (a sound segment, a picture, the poem itself).
2. **Vote:** the class says first what it thinks. In the lesson the step is marked `"predict": true` (I3): shown and evaluated for the vote and for branching, never counted.
3. **Resolution:** the teacher shows the result and explains exactly the error the class showed — one explaining step per wrong option (`wrong:<tag>`).
4. **Talk or work:** discussion points, group work, a live contest, or a phase of a laboratory.
5. **Understanding questions:** tower questions, each student alone; they count.
6. **Exit ticket:** three individual tower questions at the end (`{"type": "mode", "is": "lesson"}` where only the lesson asks them).

Not every lesson needs every step, and the order may follow the topic. It is good to begin with a question instead of a lecture.

**Class questions** show the teacher what the class thinks: votes and predictions ("Which ball lands first?"). Each has a right answer (`correct`): a question without one makes no card, and the step that asks it is passed over. **An opinion without a right answer is a `choice` step**, not a question: `of` (what it is about), `"hold": true`, options with `label` and `hint`, and `"ask"` for your own line above them (guide-stories, part 8); the class votes on it all the same.
- Separate question entries with `"use": "lesson"` and **without `about`**: they belong to no tower and never appear in a tower's run, its levels, reviews or the learner's knowledge. `get_world_checks` reports a class question inside a tower (`question.classInTower`).
- One decision, four options, and every wrong option a typical preconception of the class with a tag, each with its explanation step.
- Never use a tower question as a class question, and never a class question as an understanding question.

| Role | Where | Counts |
|---|---|---|
| Class question (vote, prediction) | a lesson, before the explanation | no — and it is in no tower |
| Question on a tower's own path, and the check after help | path | the last contact and the review; not winning this tower |
| Tower question in a lesson, exit ticket | a lesson | yes, for each student |
| Question in the arena, a review, a story, a laboratory | anywhere | yes, for its group |

**Preparation.** Before the lesson the teacher goes through all of it alone, without a class: every step with both sides, every question tried, the lesson printable. „Przegląd" does this for towers and paths; for lessons the page **Lessons** of teacher mode does it (Learn → Lessons → Prepare). What the teacher leaves out, where the story begins and for which class it is meant is saved there; in class one tap starts it, on any device. The author writes nothing for it.

**Big screen rule.** Every lesson can be led on a big screen: each slide is understandable without clicking, and each question fits on the screen. When the story is a presentation page, the lesson shows the same page (1.2b).

What is no longer built (1.15; the app still opens old ones): a teaching path per tower, the class sessions (`classSessions`: a fixed list of items without branching), the lesson planner from a start and a target („Zaplanuj lekcję"), and units over several lessons (`units`).

## 1.7a Stories and laboratories

> **In progress — not finished yet (26 December 2026).** This section is only a general description. The real, full explanation of how a story and how a laboratory should be built, step by step and with examples, is being written; this box goes away when it is there. Until then:
> - **Build towers, questions, paths and regions.** They are complete without a story and without a laboratory, and a missing one is no defect of the world.
> - **Build a story or a laboratory only when the owner asks for one.** Tell him that this part of the guide is not finished, and agree the form with him on one small example before you write the rest.
> - **What exists stays.** Do not rebuild or delete a story or a laboratory because of a general sentence here. Mend only what is plainly wrong: a wrong fact, a task nobody can solve, a `must` finding.
> - **Do not fill the gap with rules of your own,** and do not present a general sentence from here to the owner as a fixed rule.
>
> Certain are only the four structures and their boundaries (1.2b), that the computer checks every task, that a story says what it needs and what it introduces, and the syntax in the format guides.

The towers and their question groups are the **one core** of a world. Above the towers and their paths, a world may have **layers** that walk through the same core differently — read `guide-layers` before building one, `guide-stories` for a story and `guide-workspaces` and `guide-kits` for a laboratory:

- **Stories** (`episodes`) are the level above the paths: they span **several towers**, and several stories may run through the same towers. Everything goes that tells: a novel, an audio play, a podcast, a film, a story the learner plays.
  - **A story has prerequisites and introduces new knowledge, like a tower:** `"needs": ["@tower", …]` and `"introduces": ["@tower", …]` on every episode. `"needs": []` says that it is open to everyone — a good first story of a world is. `get_world_checks`: `story.noNeeds`, `story.needsBoth`, `story.needsGap`.
  - **The person asks first.** On the map a story is a person. When something of `needs` is missing she has a small lock and asks, before the story, only what is missing: what the learner recently answered well anywhere is skipped. A wrong answer has no consequence, and he can leave at any time and keep what he answered. When nothing is missing she has a speech bubble at once.
  - **`needs` may name towers and single questions (`"@question"`).** A named question is asked exactly; of a tower without named questions she asks its widest ones (those that cover most others, 1.4), at most three. Name the questions the story really builds on; then she asks nothing superfluous. Anything else in `needs` is reported (`story.needsKind`).
  - `"before"` (what she says with the lock) and `"welcome"` (what she says afterwards): one or two friendly sentences, at most about 240 characters (`story.sayLong`), optional. She asks for help or curiosity, she does not test: "Before I tell you: what do you already know about my family?"
  - **Questions inside a story are optional.** A played story asks and reacts ("Sowa z rysą"), a podcast only tells. Neither is better and no check pushes either; choose what the story needs, with the owner. Listening alone proves nothing; only answers count.
  - **After every story the app offers the same three ways,** computed from the story's links — the author writes nothing: all question groups linked to the story; only those answered wrongly in it or not asked yet; nothing. So **link every step** to the towers and groups it speaks about (`layer.unlinked`), and give every linked group a base question that needs nothing from the story.
  - **A story describes itself** with ordinary slides, sound and pictures. No own kinds or templates for a story or a broadcast („Rozmowa w studiu", „Głos w studiu", „Temat audycji" are leftovers, 1.15). What should stay the same over several episodes — the hosts, the opening, the build, a person's name and picture — the author writes into each episode by fixed production rules.
  - **Reading along:** in a story one sync span per speaker turn is enough; sentence-exact timing is not needed. (Sermons are different: they need exact times.)
  - **Show the places.** When a story happens at a certain place, name it exactly and give it a map, so that the listener can stop and see where it was (1.5). Write the name as `[[Kock|map:51.6417,22.4417]]`: tapping it pauses the story and its sound and opens the map there; closing it goes on at the same second.
  - A story never replaces the paths: help after a wrong answer comes from the base, and who wants to look something up goes to the path.
  - The first story of a region is its chapter (1.8): its first part raises the region's question, its last part answers it. When it has two or more parts (segments), the last one waits until the region's towers and laboratory are done — the only thing in a world that waits. (A story played through one flow counts as the first step only.) So put nothing into the last part that a tower `needs`.
- **Laboratories** (worksheets with brief, resources, methods, tasks, findings and deliverable): a problem the learner solves with material, on the map a house he rebuilds (1.8a). Everything is checked by the computer; free text is never graded (a write part of the deliverable is kept but not assessed). The tasks form a graph, not a chain: every open task may be worked on at any time; the learner may do three today and take his time with the others. The same worksheet can be printed (A4, the answer key separately).

**What makes a good laboratory.**
- **One problem.** Every task brings its solution nearer. About 12 tasks at most; more only where it really makes sense, for example when the whole laboratory works through one single text. No minutes.
- **A goal says exactly what is to be done, and exactly that is checked:** "Build a blinker that blinks once a second", "Join the number with the note it comes from, and mark it as a claim to check". What the task demands is checked, and what is checked is said.
- **After doing, understanding:** questions that check whether the learner understood what he saw or measured ("Look at the course of the voltage" — then: "Why does it fall more slowly at the end?").
- **Only the tools the open tasks need** (`toolbox`, `guide-kits` §13.3). A template may hold tools for many tasks and levels of difficulty; a sub-template and every task choose their part (`"from"` for tools of a later task). Never take over the whole standard toolbox. Every tool says in one sentence what it does and what it is for.
- **Help is always there.** A laboratory does not torment anybody. There is no last task "alone" without help.
- **Again, and better.** Every single task can be done again on an empty bench, for a higher level: done — without help — without help and without mistakes. A repeat counts after 24 hours; the best result stays. The laboratory has the level of its weakest task. The author writes nothing for it.

**Laboratory questions and towers.** What a laboratory asks is usually knowledge the world needs anyway. So every laboratory question belongs, where possible, to a group with a base question in a tower; then a right answer in the laboratory strengthens the tower too. For every question without a group look first whether one fits, and decide in this order:
1. **Bind it:** a tower already teaches it — put the question into a group with that tower's base question.
2. **Build a tower:** the knowledge is missing from the world but belongs there — build the tower first, then bind the question.
3. **Laboratory only:** the question opens a topic the world does not teach, for example a method that is only used, not described — it stays without a group and counts only for the laboratory. Force nothing.

A question is **checkable** when it has a correct answer or a goal on the bench, with or without a group; a missing group is only a reason to go through these three steps. (`laboratory.noCheck`; its old name was `fortress.noCheck`.) A group in **another world**: 1.8b.

**Fair checks on the bench** (`guide-kits` §13.5, §14). Every right solution passes, also one that marks more than needed; every wrong one learns what is missing.
- Where the task is "what kind is this" (who saw, who heard, who guesses), check whether the **key word** lies in a piece of the right colour — `count(segments(t, loc), it.cat == 'heard' && it.from <= N && it.to >= N)` — so that one word and a whole sentence both count. Where the place itself matters (a link between two numbers), give each target **several valid places**: the word alone, the phrase, the whole sentence.
- **Prove each scene twice:** the author's solution reaches the goal (`check_import` with the drawing's works named by id, so the server reads the stored words), and a test shifted by one word fails. Then the word count is right. Samples for "nearly right" show 0 deviations in the browser preview.
- **Questions answerable from the material:** the texts carry the judgement asked for, and the question does not itself give the numbers it asks to calculate ("30 on 5 August, 50 on 6 August: how many more?" asks nothing).
- **Word addresses depend on the text.** Correcting a Library source shifts the words after the change in that paragraph; check the laboratory again after every correction of its sources (an app warning is planned).
- Texts pupils must read stand in a **public** library; they cannot read a private one.

Rules that keep the world good:
- **The base comes first and stays the fallback.** A layer without good base help after mistakes is worse than none.
- **Nothing is copied** (1.1, 5): layers point at towers, groups, slides and questions by `@name`.
- **Knowledge is per group.** A story's concrete question ("How heavy is the rocket?") becomes a **context-bound variant** — `"scope": "narrative"`, `"owner": "@episode"`, the same `"group"` and `about` as the base question that asks the principle with other data. It counts for the group, but it is **never** asked in reviews, conquests, placement or games — only in its episode and in the check after it. Every such group needs a base member (`layer.boundNoBase`).
- **One path to one tower stays base.** What explains one tower is that tower's path; a story is for what crosses towers. Existing story units („Część opowieści", „Linia (opowieść)") and their flows stay until the world is rebuilt; a new world uses „Jednostka opowieści" for paths and `episodes` for stories (`guide-layers` 8).
- **Class questions** stay outside towers (1.7): votes and predictions use `"use": "lesson"` and never count. What should count in a lesson is a tower question.

## 1.8 Map, tags and world size

**Rules for every world.**
- One world grows: a new goal (a competition, a class) gets tags, not its own world. Several worlds stand side by side and are joined (1.8b).
- The language of a world is the language of its learners. Single towers in another language are right where that language itself is learned or the occasion demands it (an English talk).
- A new world starts with about 20 towers of the final world (after the pilot, 1.9) and grows from general to detailed: orientation, outline, part-by-part reading, then study towers. 20 towers for a novel is too thin; about 75 was right for "Dżuma".
- **Regions:** a region is a chapter. `mapHints.regions` (`guide-world-map` §5d) orders the towers into named regions, up to four levels deep.
  - **Size.** 3–8 parts on every level; towers stand directly only where a region has about 8–15 of them.
  - **A short title, and the question beneath it as the subtitle.** Every region has both, on every level, also a region that only holds other regions:
    - `"name"` is the **title**: one to three words, at most about 30 characters, a heading ("Sole", "Wrzesień 1939"). Never a question, never a sentence.
    - `"question"` is the **subtitle**: one sentence that a learner wants answered and that the towers of the region answer together; best under 80 characters, at most 200. It does not repeat the title, and it is no heading.

    ```json
    {"settings": {"mapHints": {"regions": [
      {"name": "Sole", "question": "Dlaczego sól rozpuszcza się w wodzie?", "towers": ["@tlenki", "@kwasy", "@sole"]},
      {"name": "Wrzesień 1939", "question": "Dlaczego kampania wrześniowa trwała tylko pięć tygodni?", "areas": ["@dzial-kampania"]}
    ]}}}
    ```

    | Wrong | Right |
    |---|---|
    | `"name": "Dlaczego sól rozpuszcza się w wodzie?"` | the question goes into `"question"`, the name is "Sole" |
    | `"name": "Sole i ich właściwości w roztworach wodnych"` | "Sole" |
    | `"question": "Sole i ich właściwości"` | a real question somebody wants answered |
  - **Chain or set.** Every region says how it is built: `"build": "chain"` or `"build": "set"`, a set also its `"base"` (1.8c).
  - **`mapHints` is one field.** An import replaces it as a whole (1.9, 6). Whoever adds a question to one region reads the stored `mapHints` first (`get_knowledge_setup`) and sends all of it again; otherwise the other regions are gone.
  - **The chapter has the same steps everywhere:** the question (the first part of its story) → its towers → its laboratory → the answer (the last part of the story). A missing step is left out; towers alone are a complete chapter. A conquered chapter stays conquered, also when its towers fade.
  - **A place to begin.** At least one region needs nothing before it: its first towers have no prerequisites, and one story there has `"needs": []`. When several regions are possible, the app offers two or three, first those whose prerequisites are won; the order of the list in `mapHints.regions` is only a hint.

**Tags.**
- Read the existing tags (I5) and reuse them. Tags form a network with levels (a subtag may have several parents; a parent shows every tower below it). Typical: competition and stage, thread, topic — never "suits a lesson" (that is a story's `"use"`).

**Implied knowledge — switch it on.** `settings.implied` with `"on": true` (defaults: weight 0.5, decay 0.5, threshold 0.85, `spotCheck` 0.1): right answers on harder questions count as evidence for the prerequisites, so a learner working at the top is not asked the basics again and again in reviews. It only plans reviews; a tower is never won by it (covers does that, 1.4). Trap questions get `"alwaysAsk": true`; towers whose questions do not prove their prerequisites (history-of-science towers, for example) get `"evidence": false` on their questions. A variant group is one piece of evidence. Exact keys and an example: the `knowledge-base` format.

**What the learner already knows — the arena, no test.** There is no placement test any more (`explore`, "Sprawdź, ile już umiesz"). Whoever knows something already goes into the arena and chooses the size himself: the whole world, a region, a sub-region, a tower, a tower with its foundation ("Zdobądź kaskadowo"). The author builds nothing for it. What helps him is `covers` (1.4): one right answer to a hard question spares the easy ones.

**Question paths** (`paths`, the signpost "?") were removed on 20 December 2026: the app does not show them, an import ignores them with one note, and importing the whole world deletes the old ones. What such a path led through is a story (1.7a); the question itself is a good title for it.

**Sizes.**

| Size | Towers | Today | Shape |
|---|---|---|---|
| Small project | 10–30 | Romantyczność (15) | one start path, one story open to everyone; 1–4 areas; one import file |
| Medium | 30–100 | Konkurs Teologii (31), Bierzmowanie (40), Chemia (86) | 3–8 areas; tags for stage and goal; some stories |
| Large | 100–300 | Historia (150), Literatura (233), Science (239) | two area levels; ladder of paths; bridges; implied knowledge |
| Giant | 300+ | Pismo Święte (574) | multi-level tags; the map shows only the chosen slice (C2); above ~400 towers or 20,000 elements: one world in parts (below) |

**Splitting a huge world into parts (10 December 2026).** A world with more than about 400 towers, or more than 20,000 elements (one import file holds at most 20,000), is split into parts. The parts stay one world; learners load only the parts they study.
- **Cut.** Parts of about 50–400 towers, each a coherent area — a book, a period, a topic — with few prerequisites into other parts. Prerequisites across parts point to foundational or earlier parts, never in a cycle.
- **Shared file first.** ONE file without `"part"` and without `"wholeWorld"` holds what every part uses: kinds, settings, views (also the world-map view), the tag entities (the tag tree), graphics, kits. **Never use `"wholeWorld"` without `"part"` in a split world** — it would delete every other part.
- **One file per part:** format `recreatio.cogita.course` with `"part": "<name>"` and `"wholeWorld": true`. It holds the part's towers with everything about them: questions and slides whose `"about"` points to its towers, help slides, and the part's flows (paths, stories). `"wholeWorld"` then removes only items stamped with THIS part that the file no longer contains; things without a part are never removed by a part file. An entry belongs to the part of the file it last came with (stored as `_part`).
- **Flows stay in their part** (or end at a tower of a part the part requires). A flow touching more than 40 towers is loaded for everyone.
- **Across parts,** name towers by their lasting names (`@name`). **Import order:** the shared file, then the parts from the foundations upward — a referenced tower must already exist.
- **Part names** are short, stable and human: learners see them in the part picker. A number prefix orders them ("01 Foundations", "02 Algebra"). The name is the key — keep it unchanged across re-imports.
- **What learners see.** When someone opens the Nauka of a world with at least 2 parts and at least 400 towers (or 5,000 entries), the app first loads only a small sealed index and asks which parts to load (remembered per device, changeable in the map menu, or "load the whole world"). Towers of other parts that the chosen parts require are loaded too, drawn grey outside the dashed outlines of the loaded parts; paths that lead into unloaded parts end at the border. While only parts are loaded the base is read-only: editing, imports and deletions need the whole world.
- **Classes.** A class sub-world (a view with `forClass` and `landscape.only`) makes its students load only the towers given to the class plus, greyed, what those require — they get no picker. It orders what students see and load; it is not a protection.
- **The index** (doc kind `worldindex`, sealed like every entry; the server never sees parts or tags) is built automatically by an author's browser — 45 s after a save or import, or when an author opens the whole world and it is missing or stale. Never put it into an import; it is not in exports nor in `get_knowledge_setup`. Things referenced by more than 12 towers and all tag entities count as shared (always loaded).

## 1.8a The world model: one measure, the Guardians of Knowledge, ranks, laboratories, helpers (26 December 2026)

The app computes everything the learner sees on the map — won towers, warnings, region share, rank, what comes next — from one measure: how well each question group is known. It is never stored as a verdict, so the map, the rank and the next step cannot contradict each other. You write the world as before; this section says what the model reads from it.
- **One clock: knowness.** After a right answer a group stands far above 100 % and sinks; every repetition makes it sink more slowly (with the normal settings below 100 % after 15 minutes the first time, after 3 days when repeated a day later, after 3 weeks when repeated a week after that). Three limits:
  - **below 100 %** a group is due for review; nothing changes at the tower;
  - **all groups of a won tower below 30 %**, or the tower would fall within a day: it **warns** (its land turns amber, and its box says so; nothing on the map moves by itself);
  - **all groups below 10 %**: the tower **falls** and no longer belongs to the learner's land. One group at 10 % or more holds it.
- **Where answers count:** in the arena (also when a round was broken off), in reviews, in stories, in laboratories, in tower questions of a lesson, on the paths of other towers; and questions covered by a right answer (`covers`, 1.4). **Not** for winning: answers on the tower's own path — they only record the last contact. Never: class votes and predictions (`"use": "lesson"`, `"predict": true`).
- **The Guardians of Knowledge.** On **every** tower stands its Guardian; one sees him, and the banner of a won tower, as soon as the towers stand at their full height (in a region of towers), without choosing one. He is no enemy: he keeps the knowledge until somebody comes who has it.
  - **Never won:** he is pale. **Dots over his head** show the state, the same on the map and in the arena: green = known (10 % or more) or answered right in this round; red = everything else. In a round of repetition the dots run from red over yellow to green by how well each group is still known.
  - **Won:** he holds the banner, and his colour runs without steps from green over yellow and orange to red, by how much the learner still knows. On top of the tower lies the **knowledge circle**, a pie chart of all its groups: green = firm (from 100 %), orange = due (10 to 100 %), red = no longer known (below 10 %).
  - **Fallen:** he comes back in full red. All dots are red again.
  - **A tower is chosen:** its Guardian stays on top, and the Guardians of the towers beneath it come to help him. Only Guardians of towers never won or fallen help; as long as one group of a tower is at 10 % or more, its Guardian — even a red one — stays at home. Together they build a wall round the chosen place. "Zdobądź kaskadowo" takes on all of them; the single challenge ("Zdobądź — tylko ta wieża") is one Guardian from the first question to the last, nobody joins him, also after a wrong answer. **A centre is chosen:** all who may help gather round it.
  - **The arena, at any size:** the whole world, a region, a sub-region, one tower, a tower with its foundation. Every Guardian of the target takes part; in a large one the learner may go group by group. Known groups are not asked, also when they are already due — the arena wins, the review repeats. One exception: when a Guardian has several red dots left and only one open question, he asks the least known other questions of his tower in between, so that the same question never comes twice in a row; each right answer turns one dot green.
  - A right answer turns its dot green, and the dots of everything it covers, at every Guardian who has them; they stay green until the round ends, however long it takes. A wrong answer gives the asking Guardian one more red dot; an easier question follows (one this question covers; in a cascade, a region or the world else one from the foundation; at one chosen tower only one of its own), then he asks again. A Guardian with only green dots comes over to the learner's side, and the tower is won. Without one mistake at this tower in the round it is **fully won**: a golden star over its banner.
  - **The order:** first the question that turns most dots green at once, then the deeper tower. The learner may choose who asks next.
  - **The end:** when all have come over, when the learner goes back to the map, or when his tries are used up (as many as questions were open at the start; every wrong answer takes one). What is won stays won, and the right answers of a broken-off round count like any others.
  - **What this asks of the author:** `covers`; every question understandable on its own (1.4), because it stands alone on the screen; variant groups, so that the second try is not the same question; and in every tower an easier question to fall back on.
  - **Repetition is a round of its own:** only the Guardians come who have something due, and they ask exactly that. All of them stand in the arena together and ask in random order, never the same one twice in a row while another still has a question. One round takes at most 24 questions; when more is due, the least known come first. It counts like every review. You provide nothing — but the questions of different towers come mixed, so each must be understandable without the one before.
- **Teach me or conquer.** A region and a tower offer both. A tower's box says, in this order: teach me (its path, the most prominent), conquer in a cascade, conquer only this tower. "Teach me" leads along the paths, in a region along all its open towers, foundation first (in a region written as a set: its base, then the order of its list, 1.8c) — so write good paths (1.6).
- **One next step.** The house offers first: learn (the learner's saved way, what warns, or the next tower of the chapter) and listen (the next story he can hear), and beside them **repetition** ("Powtórka"), as soon as anything in the world is due. Unfolded, it shows everything possible now, also laboratories (one he has begun or can begin) and repetition. They appear only where the world has what they need: regions with a beginning, stories with `needs` and `introduces`, laboratories with their towers.
- **The words are peaceful.** No attack, enemy, battle or defeat, on the map and in what you write for it (`before`, `welcome`, region questions, rank names). A war may of course be the subject of a history world.
- **Region.** Its share is weighted by effort (high towers count more): not discovered, discovered, mastered. Regions may need each other, also in a circle and also a later one: that is the normal build of a subject. A circle of the towers themselves is an error. Of the prerequisites, the map's check for authors looks only at how a region is built (1.8c): at a chain of 5 or more towers that hardly need each other (`regionLoose`), at a set without a foundation (`regionNoBase`) or with towers that do not stand on it (`regionBaseUnused`), and it asks about a chain that may be nothing but the order of the source (`regionChainByOrder`).
- **Ranks** read a region: 1 under the first threshold; 2 from it and every core tower started; 3 from the second and every core tower conquered; 4 from the third and the region's laboratories finished (a region without a laboratory reaches 4 at the third threshold). Never awarded, computed, and a rank wobbles for `graceDays` before it drops. They are shown only in the travel book. Core towers are computed (the towers most others build on); mark more with `ranks.core`. Settings, all optional:

```json
{"settings": {
  "ranks": {"thresholds": [25, 60, 90],
            "names": {"pl": ["Nowy", "Odkrywca", "Znawca", "Mistrz"]},
            "graceDays": 7, "core": ["@kwasy"]},
  "helpers": [{"name": "Sowa", "stories": ["@odc-1", "@odc-2"], "freedBy": "@odc-1"}]
}}
```

`thresholds`: three ascending shares (1–100) for ranks 2–4. `names`: four names per language en/de/pl (or one list of four for all); conditions never change. `graceDays` 0–60. Problems and unresolved `@refs` are reported by `check_import` with their path (`settings.ranks.thresholds`, `settings.helpers[0].freedBy`).
- **No clock.** There is no clock in a challenge, on a path or in a story, and a late answer is never wrong. Only live contests have one. `"time"` and `"difficulty"` on every question (1.4) therefore never press anybody: they say how big a tower is and what an answer is worth.
- **A laboratory = a worksheet, on the map a ruin the learner rebuilds.** Every laboratory, in every subject, is the same house in stages 0–10: a ruin, then cleared, foundation, scaffold, half walls, walls, openings, roof beams, roof, windows and door, and at 10 finished, with light in the windows (the simple graphics show one mark in three states). The stage is the finished share of its tasks **by their `"weight"`** (default 1, the weight of the assessment) in tenths, rounded down: the first finished task gives at least stage 1, stage 10 only when everything is done. Knowledge in the towers, reviews and fading never move it, and the highest stage is kept. The author writes nothing for it, and nothing of its content is shown on the map: its name says what it is about.
  - **It stands like a tower.** The towers it needs (`"needs"` in `mapHints.labs`, else the towers of its `"review"` phases) are its prerequisites. So it is placed after them, in the region holding most of them, raised and sized like a tower with those prerequisites, with a road from each; it never stands at a hub (guide-world-map §11.2).
  - **Going in is always possible.** While needed towers are missing, it shows a small lock and its box names them as what would help; this closes nothing. Going in, the camera goes closer to the building and the bench grows out of it; going out, the bench shrinks back into it and the camera returns to where it stood. One device setting reduces this to a soft change (`guide-world-map` §9.1).
  - **Rank 4 (Master)** of a region asks its laboratories finished: a laboratory counts as finished at stage 10, for the lowest region holding every tower it needs.
  - **Let the computer check every task**: a question with a correct answer (steps, `final`, formula, or a scene with a goal; scope `"worksheet"`), or bench work with `"goal"`, `"check"` or `"criteria"` (guide-workspaces 18). Give the question a `"group"` where the knowledge belongs to the world (1.7a); a right answer then counts for the group and its tower too. A missing group is only a hint.
- **Helpers.** A helper group (`settings.helpers`) is a set of characters tied to episodes (stories); it is freed once by `freedBy` (a short first story — default the first listed — or `"any"`), then travels the island. The people show a speech bubble or a lock like every person of a story (1.7a). The episodes must name towers (`needs`, `introduces`, links) (`helper.noTowers` otherwise).
- **Figures.** `figures.knights` (default on) draws the small people of the towers already won; leave it out unless the owner wants none. `figures.defenders` draws nothing and is not written any more.
- **Author checks.** Of the map — `check_import` warnings for a base with `mapHints` and the panel "Sprawdzenie mapy (dla autorów)": `regionLoose`, `regionNoBase`, `regionBaseUnused`, `regionChainByOrder` (1.8c). Of the world — `get_world_checks` and "Kontrola świata" (they never block): `helper.noTowers`; `laboratory.noCheck`; `mistakeTag.noHelp` (a mistake tag without help); `question.untaught` and `question.noPath` (a question no path teaches); `question.noCovers`. `get_world_checks` does not report the checks of the map.

## 1.8b Several worlds side by side (the owner, 26 December 2026)

*This section says what the owner wants, and all of it is live: links (`@@handle:@name`), parts, groups, prerequisites and `covers` across worlds, home and additions, cutting a world. Write only the keys that the `knowledge-base` format describes.*

- **One world at a time.** Only the world one is in is loaded. Going into another one loads that one. Several worlds may form a **group** (`"groups"` in the settings), for example all of physics or everything for one competition. On the map of the group every world is a round island, larger or smaller by its size, with gaps between them; worlds with many prerequisites into each other lie side by side, and one travels from island to island.
- **Joined, not copied.** What another world already teaches is named there (`@@physics:@phys/force`), never told again. Link words in slides, questions, laboratory questions and whole topics.
- **Real prerequisites across worlds.** A tower that builds on a tower of another world says so in "Wymaga", and it holds like one inside the world. For this the world knows of the others only two things: how their towers are built up (the same for everybody), and for each needed tower whether the learner **has it or not**. When he does not have it: go there and win it. Reviews and warnings stay in the world where the thing is taught. **One exception:** where the learner cannot reach the other world, the prerequisite does not hold him up, and he sees nothing of it.
- **A right answer can count in another world.** A question in physics asks the learner to rearrange an equation: whoever does it right has shown that he can do it, and the world of mathematics need not ask him again. The key is the same as inside one world, `covers` (1.4), with the question of the other world as its target. The same strictness: only where a right answer is impossible without the other.
- **A world that has grown too large is cut into several**: the owner does it in the app (Set up → "Divide or put together"), never a file. For example mechanics, electricity, modern physics and the foundations that all others need. Everything goes on working: the names (`@name`), the learners' progress, prerequisites, stories, tags, links. Prepare for it: parts with few prerequisites into each other, foundations without any into the others, never a circle between parts (above, "Splitting a huge world into parts").
- **One world has one home, and others may add to it.** The **home base** lies in one area; that is where the world really is: its settings, its schema, its map. Bases in other areas with other rights may **add** to it. Example: a public world about physics, and beside it the discussion of one particular book that only a few may see. Whoever may see both reads one common world; whoever may see only the public one sees a complete world and no trace of the other: no grey tower, no gap, no number that does not fit. So the home base must stand by itself: nothing in it needs, names or counts what lies in an addition. An addition may build on the home base, and it never changes it.

## 1.8c Chain or set: how a region is built (the owner, 26 December 2026)

Before you plan towers, decide for every region how it is built, and write the decision into the plan. There are two forms.

- **A chain:** every tower needs the one before. Right where the material itself builds: a proof, a derivation, a skill learned step by step, a story whose scenes cannot be understood out of order.
- **A set (flat):** the towers stand side by side on a shared foundation, usually an overview tower, and do not need each other. Right where a learner could sensibly begin with any of them once he has the overview: the scenes of a part of a book, the persons, places and motifs in the discussion of a work, the pericopes of a block, the events of a period, the substances of a class.

**In most material the set is the better form.** Take the chain only where you can say, tower by tower, what the next one cannot be understood without.

**The test for every "Wymaga":** could a learner who knows the overview, but not this prerequisite, follow the path of the tower? If yes, it is no prerequisite. The order of the source is not a prerequisite: it stays as the order of the region's `"towers"` list, as tags and as the line.

**Inside a set, links stay only where they are real:** a tower that continues the scene before it; a joining tower, which requires exactly the towers it compares (a relation needs both persons). A region may therefore be a set with a few short chains in it.

**Regions of different form stand side by side in one world:** the scenes of a part as a set, the development of one person through her thread towers as a chain.

**The price, to be weighed and reported:** prerequisites also feed implied knowledge (`settings.implied`, 1.8), tower height and the order on the map. In a flat region a right answer says less about the towers beside it. Do not flatten mechanically, and do not chain mechanically.

**Write it into the world:** `"build": "chain" | "set"` and, for a set, `"base"` on the region (`guide-world-map` §5d, with an example of each form). Without it the app detects the form.

- **What the app does with a written set.** Its base stands at the entrance of the region, the other towers behind it as a fan in the order of the list. "Teach me" and the next step take the base first when it is not known, then the towers in the order of the list; the learner may choose any open tower. Nothing changes in what counts as known, won or mastered.
- **What detection cannot do.** It only decides which warnings apply; the fan and the order of learning come with the written `"build": "set"` alone. And a region that holds its own overview tower counts as a chain until it says "set", because the links to the overview lie inside it. So write the form on every region.

## 1.9 Process

0. **Ask the owner** (1.0a) and store the answers (`settings.audience`). Do nothing else before.
1. **Read** (1.0) and state the format dates you rely on.
2. **Plan the towers**: goal, direct prerequisites, area and tags per tower, the title and the question of every region (1.8), the build form of every region — chain or set — with one sentence of reason (1.8c), the dimensions (1.2a), the stories the owner asked for with what each needs and introduces (1.7a). Check for equal steps, measured in minutes (1.3), and for no cycles.
3. **Pilot.** Write a few complete towers — path, help slides, variant groups — and let the owner walk them in the app (on a phone) before the rest is written. Then write the first 20 towers completely, then grow. **Also when the request says "final JSON"** or the world is small: deliver the pilot first and say why. If he then expressly wants everything at once, deliver it and name the risk. In one five-tower world every content defect the owner found later would have shown in a one-tower pilot.
4. **A new base:** connect its library sources (Settings → sources, `settings.sources`) **before** the world import; otherwise references to library works are blocking errors.
5. **Check the import before delivering.** Send the finished file through the MCP import check (I12). It writes nothing and returns exactly what the app's import would say. Deliver only a file with zero errors, and explain the remaining warnings. **Zero errors proves only that the file imports** — not that a slide explains anything, that a story is worth reading or that a question was prepared. Content is tested by the review (10) and the owner's walk (3). **When the import check cannot be reached** (a large file breaks the connection): send it in pieces, then without `run`; if that fails too, run your own validators, say openly what is unchecked, and ask the owner to look at the import preview. **Expected map notes:** `map.unreachableSteps` appears on paths with help steps (help is reached only from wrong answers) — also in Fizyka; it is not a defect — report it only when a step of the main way is listed. Since 11 December 2026 `map.lineStartsMid` is reported per path only when the mid start is on the main way (help steps excluded; the rest is one aggregated info line), and `map.cardsWithoutSlide` only for towers where no slide of the tower's story unit comes before a question group at all (the rest is one world-level info line): a group is taught by the slides of its unit as a whole, not by one slide per question. This applies to every Recreatio import you prepare.
6. **Deliver one file** that holds the whole world, not a chain of patches (`"wholeWorld": true` when the file is the whole base). **An import adds, it does not replace an entry:** a field the file does not name stays as it was; `"field": null` deletes it; a list replaces the whole old list. So a file that no longer names an old field has not removed it. Removals go into it explicitly (`{"ref": …, "remove": true}`); before removing, check with `get_entry` that nothing else points to the entry. A file holds at most **20,000 elements, removals included** (the format's limit; Fizyka is one file of about 10,500). A world above that, or above about 400 towers, is split: one shared file without `"part"` and `"wholeWorld"`, then one idempotent file per part with `"part"` and `"wholeWorld": true` (1.8, "Splitting a huge world into parts"). Never import yourself: the owner imports, and the MCP is read-only. **Tell the owner** what waits for him on the import page: plain changes are switched on; serious ones (a deletion, a shorter list, another right answer, another prerequisite) wait for his own yes or no, one by one, and nothing is written before he presses the button.
7. **Change through the builder.** Keep the world's source in a builder script, never hand-edit output JSON, and rebuild after every change. Give the owner the builder with the file, or keep it in the repository. If it is lost, the base itself is the source: read it back with `search_entries` (`includeData`) and `get_knowledge_setup`, and build from that.
8. **Check automatically.** Every rule that can be tested gets a validator: slide length by kind, flash, option-length statistics, repeated parts and the centre of the options, dates and other extras in options, the number of right options in `many`, every slide of a path tied to a question group, quotes equal to the library text, prerequisite chain for every question, every wrong edge reaching help, no repetition at the end of a path, `"time"` and `"difficulty"` on every question, the minutes per tower (1.3), a title and a question for every region, a nudge or a noted reason for every question and slide (1.5). Also test the flows for dead ends, and prove every scene of a laboratory twice (1.7a). Run `get_world_checks` (I2) on the live base before you start and after the owner's import.
9. **The blind test** (1.4) over all new questions, tower by tower.
10. **Review once — not optional.** A model that did not write the text does one correctness review and one walk-through from the learner's point of view, with concrete findings. Then do **one** repair, and stop.
11. **When the owner points out one error,** search the whole world for the same kind of error before you report back.
12. **After the import,** compare the counts in the base with the file and read a few entries.

## 1.10 Improving a world

- **Read the intake and the feedback first:** `settings.audience` (if it is empty, ask the questions of 1.0a), then `get_feedback` for the base, with `state: "open"`. Fix what users reported. Keep what they marked as good.
- **Mark or delete what you handled — always.** Every feedback item you acted on goes into the import file (I6): `{"id": "<id>", "state": "done", "note": "what changed"}` when you fixed it (it stays, with the note), or `{"id": "<id>", "state": "remove"}` when it is no longer relevant (obsolete, about something you removed, a duplicate) — the item is deleted in the same save. An item may point at an entry the same file removes. The preview and `check_import` warn about open feedback on entries your file changes or deletes but does not name. Name the ids in your report.
- Run `get_world_checks` and treat its findings as the to-do list next to the feedback; start with everything must, then `path.wrongSameAsRight`, `mistakeTag.noHelp`, `path.repeatsAtEnd`, `path.roads`, `story.noNeeds` and `tower.longConquest`. Where the world differs from the recommended standard (for example three conquest levels), ask the owner whether to switch, and do not switch silently.
- **Bringing an older world to this state.** The list in 1.0b is the work list. In this order: what stands wrong in front of learners (questions that give themselves away, help that only repeats, empty openings and closings, texts about the app), then the groups (one thing in several ways), then `"time"` and `"difficulty"` on every question, then the size of the towers — only now, because only the two numbers show which tower is too long —, then the prerequisites, region by region, with the test of 1.8c (write the form on the region, and report per region how many links were kept and how many dropped), then what is missing (a nudge at questions and slides, `covers`, `needs` and `introduces`), then the build (regions with a title and a question, parts). Towers, questions and their `ref`s stay wherever the thing stays the same.
- **When a world counts as renewed.** Not when some of its towers are better, but when all of this is true of the whole world: every question has both numbers; every tower lies at about 4 to 6 minutes by them, or you can say why not; every region has a short title and a question; every question and every slide was looked through for a nudge. Count it, and give the counts in your report ("time and difficulty on 812 of 812 questions"). What is not done yet, say so.
- Apply a fix in one world to another world only after asking. Propose it, though.

## 1.11 Working with subagents

- Give each subagent a written brief file, about five towers, and its own scratch directory. Run at most about 20 at a time, and ask for one-line answers.
- Match the model to the task: a strong model writes entries, keys, help slides and bridges and does the independent review and the learner's walk-through; a mid model writes and rebuilds towers; a small model only does mechanical checks (counts, links, formats). **Do not use a small model for proofreading Polish** — in Fizyka it made 30 suggestions of which one was real.
- **Three rules that were paid for.** A subagent never changes which answer is right, it only reports. Every subagent has its own directory and its own scripts; none writes where another writes. Estimate the cost first and tell the owner before a large run.
- The main agent designs, writes the validators and merges.

## 1.12 Integrity and communication

- **Competitions.** Never reproduce a confidential commission test, never tailor materials to a test before the exam; afterwards discuss topics without the test's question numbers.
- **Copyright.** No copyrighted full texts and no access keys in repositories. Slides are your own summaries. Pictures, music, films and recordings only where the owner may use them: note source and licence, and tell him what is still open.
- **Persons.** No private data of learners in a world, neither in examples nor in feedback notes. Living persons only with what is publicly documented.
- **Language.** Content in the world's language (Polish for the current worlds); conversation in the owner's language (he often dictates in Polish or German — read transcription slips by their meaning); prompts for Claude Code in English and self-contained.
- **Acting and reporting.** Act on clear requests, state the assumption you took, and ask only when a wrong guess is expensive — except for the intake (1.0a), which is always asked. Report briefly: the result, the numbers before and after, what the owner must import or decide, the feedback ids addressed, and what was **not** verified.

## 1.13 Checklist

**Intake**
- [ ] The questions of 1.0a are answered (or the assumptions stated) and stored in `settings.audience`.
- [ ] The owner walked the pilot towers — also when "final JSON" was asked for.

**Structure**
- [ ] Many-dimensional, not a text (1.2a); `world.linear`, `world.oneLevel` and `world.noThreads` are absent.
- [ ] Equal steps, direct prerequisites, no cycles.
- [ ] Every tower has questions whose `about` is that tower and takes about 4–6 minutes, added up from `"time"` and `"difficulty"` (no `tower.longConquest`); no question was added or dropped to reach a number; a group asks one thing in several ways.
- [ ] Every tower has a self-study path with `"use": "self"`; no tower has a second, teaching path; every story says which of the four kinds it is (1.7).
- [ ] Every slide of a path leads to a question group of its tower; no table of contents at the start, no choice with one possibility; every choice really gives something (`path.roads`).
- [ ] No path ends with a block of questions, a review, a question asked before or a retelling (no `path.repeatsAtEnd`); a list to remember only where it helps.
- [ ] Every story says what it needs and what it introduces (no `story.noNeeds`, no `story.needsBoth`); at least one is open to everyone (`"needs": []`), if the world has stories.
- [ ] A story's `needs` names only towers and single questions (no `story.needsKind`); its person asks only those before the story; `before` / `welcome` (if any) are one or two friendly sentences (no `story.sayLong`).
- [ ] `"covers"` stands on the questions that join several things, and only where a right answer really contains the easier question; no `preview.covers` findings, no `question.noCovers`.
- [ ] Every region has a short title in `"name"` (no question, no sentence), its question as the subtitle in `"question"`, and about 8–15 towers (or 3–8 subregions); one region needs nothing before it (1.8).
- [ ] Every region is a chain or a set on purpose (1.8c); "Wymaga" holds only what a tower cannot be understood without; no `regionLoose`, `regionNoBase`, `regionBaseUnused`; every `regionChainByOrder` was looked at.
- [ ] The first story of a region raises its question in the first part and answers it in the last; nothing a tower needs stands only in the last part.
- [ ] Every slide is linked to its tower, or deliberately to none (road slide); no line above a slide says who speaks.
- [ ] Every structure keeps its task (1.2b): no path through several towers, no story that works through every tower like a path, no story with tasks and findings, no laboratory where the learner only watches.
- [ ] Every path ends at one tower or at an outer fork, with one start and one end, and every question has `right` and `wrong`.
- [ ] Forks describe themselves; labels ≤ 32 characters, hints ≤ 100.
- [ ] Levels are 75 % any and 90 % one, or the owner decided to keep another setting.
- [ ] Implied knowledge set (`settings.implied`, `alwaysAsk` on traps, `evidence: false` where a tower proves nothing below it).
- [ ] World model (1.8a): no fighting words in what you wrote for the map; helpers and laboratories (if any) have towers and checkable tasks; `get_world_checks` shows none of `helper.noTowers`, `question.noPath`, and no `laboratory.noCheck`.
- [ ] Stories and laboratories were built only because the owner asked for them, after he heard that their full explanation is still in progress (1.7a).
- [ ] Laboratories: every question checkable; each question without a group went through bind / build a tower / laboratory only; every scene proved twice; no free text graded; only the tools the tasks need; every goal says exactly what is checked; about 12 tasks at most.
- [ ] No leftover of 1.15 in a new world: no own revisions, collections, templates or fact kinds, no class sessions, no units, no own kinds for a story or a character.

**Questions**
- [ ] No `flash` unless unavoidable; everything is graded by the computer.
- [ ] The blind test is passed: the pupil who combines well finds nothing (1.4) — no extras in options, one thing per question, no centre, no fixed number of right options, no question that gives away its neighbour.
- [ ] No wrong option that is true for a kind reader; every claim to judge has its author; quotation marks only round exact words; disputed readings name whose reading is asked.
- [ ] Nothing general; each question is self-contained.
- [ ] Every question has `"time"` and `"difficulty"`, estimated and not copied: 1 = 30 seconds for somebody who sees it for the first time (1.4).
- [ ] A nudge stands at every question where one is possible and sensible, otherwise the reason is noted (1.5); none gives an answer away, neither this one nor a neighbour's; the same thing has the same picture everywhere.
- [ ] Every question is taught by a slide in its chain and names it in `"explain"`.
- [ ] Feedback on every answer: `"feedback"` per option, `"explanation"` for the other forms; the correct option is longest in ≤ 30 %.
- [ ] Every wrong answer reaches its own explaining slide (no `path.wrongSameAsRight`, no `path.helpRepeatsMain`), which says why and is enough by itself; frequent tags have their own help (`byTag`); `then: "continue"` unless the owner wants `retry`.
- [ ] No class question in a tower.
- [ ] Context-bound questions (episodes, laboratories) have `scope` and an `owner` of the right kind; where they share a group, the group has a base member; none sits in a base flow (no `layer.*` must findings).

**Text**
- [ ] One thought per task or explanation slide; story slides hold the learner; the rhythm of slides and questions thought over for each path.
- [ ] A nudge stands at every slide, story step and scene where one is possible and sensible, otherwise the reason is noted; it is quiet, and none tells what comes later (1.5).
- [ ] A map wherever position, border, way or front is explained.
- [ ] No meta-text and no hesitation; disputed points only in "Dla dociekliwych"; help slides do not infantilise.
- [ ] Quotes checked with `read_text`; own interpretations marked; library citations with exact places.
- [ ] Terms explained within the chain; every slide read as the learner in `settings.audience`.
- [ ] Stories told (who, what happened, what was said, how it ended), not summarised.
- [ ] Every date and disputed claim checked in two independent sources; web sources as footnotes `[^1]: Publisher, [Title](url), year.`
- [ ] Every question comes after all the slides it needs, not just one that mentions the answer.
- [ ] What a story invents is said once; pictures, music and recordings have a source and a licence.
- [ ] Every moving drawing earns its place, has a chosen role (noted), at most three controls, its own short slide on a phone, and was checked at the start values and both ends of every slider (`guide-visuals` §9b) — or the report says it was not seen.

**Map and delivery**
- [ ] No `explore` and no `paths` in the file.
- [ ] Tags reused from the existing list.
- [ ] Lessons (if any) work on a big screen; no times; nothing for the teacher only stands on a slide.
- [ ] What another world teaches is named there, not copied (1.8b); nothing public needs or names what is private.
- [ ] Library sources connected before the import; the import check (I12) returns zero errors; the owner knows that the import page switches on additions and plain corrections by itself, while a deletion, a shorter list, another right answer and another prerequisite wait for a decision.
- [ ] Open feedback read; addressed ids resolved in the file.

## 1.13a Quality marks and how to recognise them

A world is good when one can read off the built world itself that every part does its task. The checks recognise the form, not the content: whether an overview really overviews, whether a question is worth asking, only reading and the users' feedback show. The tables say, per part, what to look at and which check helps.

**The world as a whole**

| Mark | How you recognise it | Check |
|---|---|---|
| Several levels of detail | overview towers that scene towers build on; deepenings as `detour` | `world.dimensions` shows at least 2 levels; no `world.oneLevel` |
| Threads across the source | stories through several towers, tags across parts, joining towers | no `world.noThreads` |
| Not one long chain | few towers have only one prerequisite and one successor; from 90 % the world counts as a text | no `world.linear`; "in a chain" in `world.dimensions` |
| Equal steps | every tower takes about 4–6 minutes: its groups × 30 seconds × `time` × `difficulty` | no `tower.longConquest`; adding up |
| Nothing twice | every fact, question and explanation once, linked | reading |
| Audience stored | `settings.audience` describes learner, situation and purpose | `get_knowledge_setup`, section `settings` |

**Regions**

| Mark | How you recognise it | Check |
|---|---|---|
| A title that is a title | one to three words in `name`, no question, no sentence | reading |
| A real question as the subtitle | one sentence in `question` that somebody wants answered, not a heading; its towers answer it together | no `region.noQuestion`; reading |
| Right size | 3–8 parts per level, about 8–15 towers where towers stand | counting |
| Built as a chain on purpose | you can say, tower by tower, what the next one cannot be understood without; `"build": "chain"` | no `regionLoose`; every `regionChainByOrder` looked at (map check) |
| Built as a set on purpose | whoever has the base can begin with any tower; links among the towers only where they are real; `"build": "set"` with its `"base"` | no `regionNoBase`, no `regionBaseUnused` (map check) |
| A place to begin | one region without prerequisites, with a story open to everyone | reading; `story.noNeeds` |

**Towers**

| Mark | How you recognise it | Check |
|---|---|---|
| One step forward | neither a bare definition nor several new ideas; neighbours of similar size | reading; `tower.longConquest` |
| Direct prerequisites | "Wymaga" names only what is needed right before; no cycles | the import preview |
| One or two key questions | `"core": true` on the question that carries the tower | no `tower.noCore` |
| Own path | a path with `"use": "self"` leads to it | no `question.noPath` |
| Groups that test understanding | three or four different ways to one thing; whoever understood it once answers them all | reading |
| Options do not give themselves away | the correct option is the longest or the only shortest in at most 3 of 10 questions | no `tower.longestCorrect`, `tower.shortestCorrect`, `tower.lengthSpread`, `tower.positionSkew` |

**Paths**

| Mark | How you recognise it | Check |
|---|---|---|
| One path, one tower | it ends at its tower or at an outer fork | no `path.severalTowers` |
| Only what the tower asks | for every slide you can name the question group that needs it | reading; `question.noPath` for the other direction |
| A good rhythm | neither long reading without a question nor slide, question, slide, question; questions join several slides | reading; `path.slidesInRow`, `path.questionsInRow` are hints |
| Choices that give something | different pictures for one thing, or parts in free order; no empty choice | `path.roads` |
| Help after every mistake | an own help slide that says **why**, enough by itself; then an easier question of the same group | no `path.wrongSameAsRight`, `path.helpRepeatsMain`, `mistakeTag.noHelp` |
| No closing block | it ends when the thing is explained; a list to remember only where it helps | no `path.repeatsAtEnd` |
| Shows something | a map, a graphic or a quiet line at every slide where one is possible | counting; reading |

**Questions**

| Mark | How you recognise it | Check |
|---|---|---|
| Graded by the computer | no `flash` | no `question.flash` |
| Does not give the answer away | the pupil who combines well finds nothing (1.4) | the blind test; `tower.*Correct`; feedback of category "answer" |
| Weighed | `time` and `difficulty` on every question, estimated from 30 seconds for an ordinary one | counting; reading |
| Shows something | a map, a graphic or a quiet line at every question where one is possible, without any answer | counting; the blind test (1.4) |
| Answerable from what was shown | everything needed was explained before or lies in the material | `question.untaught` covers only the slide chain; reading |
| Stands alone | book, place and person named | reading |
| Feedback on every answer | `feedback` per option, otherwise `explanation` | no `question.noFeedback`, `question.noExplanation` |
| Names its slide | `explain` points at the slide that teaches it | no `question.noExplainSlide` |
| Says what it contains | a question that joins several things names the easier ones in `covers` | no `question.noCovers`, `preview.covers`; reading |

The owner's feedback of 25 and 26 December 2026 shows the defects no check finds: dates in the options of "Where was the last battle?"; Hans Frank and Kraków in one option; an order question that shows the years, so one only orders numbers; a prompt that gives 30 and 50 and asks for the difference; a claim about burning barrels without its witness; a question that asks a judgement the given texts do not carry.

**Stories** — general marks only; the full explanation is in progress (1.7a)

| Mark | How you recognise it | Check |
|---|---|---|
| Says what it needs and introduces | `needs` and `introduces` on every episode; at least one open to everyone | no `story.noNeeds`, `story.needsBoth`, `story.needsGap` |
| Asks little before it begins | `needs` names the few questions the story really builds on | reading; no `story.needsKind` |
| Linked | every step names its towers and groups | no `layer.unlinked` |
| Every group has a base question | the check after the story needs a question that needs nothing from it | no `layer.boundNoBase` |
| Sound, picture and text complete | every step has its sound, every picture its `alt`, the sync text fits the recording | `cards.episodeMedia`; no `story.imageNoAlt`, `story.syncUnmatched`, `story.vtt` |
| Told, not summarised | a concrete place, something happens, someone has something to lose, something goes wrong | listening |
| Written for the ear | numbers in words, short quotes, no reference to other episodes | the production check; listening |

**Lessons (stories with a teacher)**

| Mark | How you recognise it |
|---|---|
| Parallel to its story | same towers, the story's building blocks, nothing copied |
| Fit for the big screen | every shown step readable without clicking; every question on one screen |
| Two sides kept apart | talking points, expected answers and background only for the teacher |
| Asks first | a vote or prediction near the start, no lecture |
| Every error has its explanation | every wrong option of the vote has a tag and its own explaining step |
| Free | no times; every step can be skipped without breaking the next |

**Laboratories** — general marks only; the full explanation is in progress (1.7a)

| Mark | How you recognise it | Check |
|---|---|---|
| Everything checkable | every task has a question with a correct answer or a goal on the bench; free text is not graded | no `laboratory.noCheck` |
| Fair checks | every right solution passes, also a longer marking; every wrong one learns what is missing | the solution reaches the goal (`check_import`); a shifted test fails; samples in the preview |
| Answerable from the material | the texts carry the judgement; the prompt does not give the numbers | reading; feedback |
| Independent starts | at least two tasks without mutual prerequisites that later meet | no `workspace.cycle`, `workspace.unreachable`; reading the graph |
| Findings as sentences | yes/no and choice findings have a `statement` | no `workspace.findingNoStatement` |
| Material locked only against spoilers | `needs` on a resource only where it would give away an earlier task | reading |
| Help always there | no task without help; every task can be repeated | reading |
| Short toolbox | only what the open tasks need, each tool explained in a sentence | the bench in the preview |
| Goals that say what is checked | place **and** group, value **and** unit | trying a half-right solution |
| Right size | one problem, about 12 tasks at most; more only around one text or one mission | counting |
| Readable for pupils | the texts stand in the public library | the preview in a pupil's browser |

**Sources**

| Mark | How you recognise it | Check |
|---|---|---|
| From the full text | every statement leads back to a place in the Library | `read_text`, `search_text` |
| Exact citation | `[@key, locator]`; at most one short quoted sentence per slide | the import preview resolves them |
| Quotes word for word | equal to the Library text, never from memory | `get_work_checks` for Scriptorium works; otherwise `read_text` |
| Two independent sources | every date, number and disputed claim twice | checking |
| Sources connected | the base's libraries in `settings.sources` before the import | otherwise blocking import errors |

## 1.14 What the current worlds show (25 December 2026)

**This section is a state of one day, before the decisions of 26 December, and not a rule.** For the present state run `get_world_checks`.

`get_world_checks` on all worlds, 23–25 December 2026. No world has a `must` finding except Romantyczność (three learning cards). The largest shared gap is help after a wrong answer. Science and Pismo Święte show that the rules can be kept in large worlds too.

| World | Towers | should | Most frequent findings | Good, keep |
|---|---|---|---|---|
| Science | 239 | 164 | only option statistics (shortest correct 64, position 56) | no findings on paths and help; 125 joining towers; two pictures for one thing on 36 paths |
| Pismo Święte | 574 | 107 | long conquest 58; 509 of 574 towers (89 %) lie as in a chain, just under the limit | almost clean at this size; 118 tags across parts |
| Historia | 150 | 279 | closing block 118, no explanation 85, stories without `needs` 14 | help after every mistake; 14 stories; 53 joining towers. **A model of the build, not of every path:** openings and closings of nearly all paths are to be rebuilt (1.6) |
| Chemia | 86 | 235 | questions on no path 86, closing block 76 | help after every mistake |
| Bierzmowanie | 40 | 668 | question without its slide 464, no help 148 | help by error tag |
| Homer | 41 | 869 | error tag without help 337, no help 254, class question in a tower 14 | several orders through the same towers |
| Bosko | 63 | 1814 | help repeats a main slide 812, long conquest 61, no threads | levels of detail |
| Literatura | 233 | 6794 | help repeats a main slide 1529, error tag without help 1480, no help 1246 | threads through the works |
| Konkurs Teologii | 31 | 541 | no help 416, no feedback per option 57 | — |
| Brewiarz | 22 | 293 | no help 222, too many slides in a row 22 | — |
| Romantyczność | 15 | 140 | learning cards 3 (must), no help 111 | small and clear |

What Pismo Święte learned the hard way: it rewrote 4,665 of its 6,737 choice questions because they gave themselves away, although the statistics had shown nothing.

Not judged: „Lituriga – baza wiedzy" (a fact base without towers), LAAG and „Lekcja – Historia" (temporary).

**To be looked through with 1.8c:** "Pismo Święte" (509 of 574 towers in a chain) and "Literatura".

**The same everywhere:** the option statistics fire in every world, above all "the correct option is the shortest" — a writing habit, not the defect of one world. No world uses `"covers"` yet. Eight worlds still hold old question paths (`paths.retired`); importing the whole world deletes them.

**Watch:** the rules of 20 December also hit finished worlds — closing blocks were standard before and are a finding now, which explains the many `path.repeatsAtEnd` in Historia and Chemia; stories need `needs` and `introduces`, missing in Historia and Chemia. The numbers are a to-do list, not a verdict.

## 1.15 Leftovers: possible, but not built any more (25 December 2026)

The app still accepts these, but they do not belong in a world. A new world contains none of them. In existing worlds they are replaced when the world is rebuilt anyway; towers, questions and their `ref`s stay.

| Leftover | Instead | Where it still stands |
|---|---|---|
| Question paths (`paths`, the signpost "?") | a story through the towers | old documents in 8 worlds (`paths.retired`); importing the whole world deletes them |
| An empty choice on a path ("Ruszamy?", "I know it / explain it", short or long) | none; a choice only where it gives something (1.6) | Historia: 150 of 151 paths open with one possibility; Bosko 20, Brewiarz 8 |
| A table of contents at the start of a path („Na tej drodze: …") | begin with the thing itself | Historia, 283 slides |
| The sentence „Ta wieża czeka teraz na zdobycie …" and other texts about the app | nothing | Historia, all 150 closing slides |
| A recap slide after three mistakes | nothing; help stands at the mistake | not counted |
| The placement test (`explore`) | the arena at any size | not counted |
| A last laboratory task `"alone": true` | every task can be repeated for a higher level | laboratories of several worlds |
| A closing block, review or `review` step at the end of a path | the path ends with its last portion; the tower tests | Historia 118, Chemia 76, Bierzmowanie 39, Konkurs 22 |
| A path through several towers | one path per tower; what crosses towers is a story | Konkurs 7 |
| A tower path without `"use": "self"` | always `"use": "self"`; `"use"` on single steps only in stories for both forms | not counted |
| A teaching path per tower | a story with a teacher (1.7) | Bierzmowanie and older worlds |
| Class sessions (`classSessions`) | a story with a teacher | — |
| The lesson planner from a start and a target („Zaplanuj lekcję") | a story with a teacher; it was never used | — |
| Units over several lessons (`units`, stages with minutes) | stories with a teacher; a lesson explains, it is no time plan | no world |
| A story as a path with its own unit kind („Część opowieści", „Linia (opowieść)") | a story (`episodes`) over the base paths | Bosko 63, Konkurs 22 |
| Own kinds for a broadcast („Rozmowa w studiu", „Temat audycji", „Głos w studiu") | a story that describes itself with ordinary slides | Lekcja – Historia |
| A line above the slide that names the speaker (`"speaker"`) | "Anna: …" in the text itself | stories of several worlds |
| A kind for characters („Postać") | none; the builder keeps name and picture the same | Historia 5, Chemia 11: they may stay until the stories are rebuilt |
| A mock test as an own revision | conquering the tower is the test | Konkurs Teologii (6 December 2026) |
| Own revisions that select key or due questions | the map leads, challenges and repeats by itself | Science: „Sprawdź, co wiesz", „Powtórki" |
| A collection with a revision on top („Trening rachunkowy") | a tower of its own that works as a tower | Science |
| Learning cards (`flash`) | forms the computer grades | Romantyczność 3 |
| Three conquest levels (75/85/95 %) | two levels, 75 % and 90 % | Konkurs Teologii, Homer, Brewiarz |
| A class question in a tower | only in a lesson, without `about` | Homer 14 |
| `"then": "retry"` — the same question again | a help slide, then an easier question of the same group | not counted |
| `fact` and `share` for variants | `group` | not counted |
| Own kinds instead of the six standard kinds („Wieża", „Slajd", „Obszar mapy", „Obszar krajobrazu", „Folie", „Lerneinheit") | the six kinds of the base | Konkurs Teologii, Bosko, LAAG |
| Fact kinds, card templates and their revisions in a learning world („Fakt", „Pozycja", „Okres", „Krok wywodu"; 15 templates, 36 revisions, 65 anchors) | knowledge in the questions and slides of towers; a fact base is a base of its own, linked with `@@` | Bosko |
| `figures.defenders` | leave it out: laboratories have no figures | not counted |
| Fighting words and military rank names on the map („Atakuj”, „Rekrut … Dowódca”) | the peaceful words of 1.8a | not counted |

**Names.** In Historia the tag kind is called „Wątek", everywhere else „Tag"; at the next rebuild it takes the common name. (The name of the built-in question kind — „Pytanie", „Frage" — depends on the language of the snapshot; nothing is to be done there.)

---

## Key to the item numbers (added for agents)

The guide was written together with a list of app features; their numbers appear above. Each is a tool or a key of a format — read its exact syntax with `get_import_format` before you use it, and use only what a format describes as live.

| In the text | What it is | Where to read |
|---|---|---|
| I2 | MCP tool `get_world_checks`: findings per base, tower and path (code, weight must/should/info, the entity, a fix hint); it never blocks an import | the tool's own description |
| I3 | `"predict": true` on a `question` step — shown and branching but never counted: a class vote in a lesson, a prediction in a story | `knowledge-base`, flows |
| I4 | the use flag `"use"`: `"self"`, `"lesson"` or `"both"` on slides, questions and steps; the condition `{"type": "mode", "is": "lesson"}` (or `"self"`); and `"use": "self"` or `"lesson"` at the top of a flow — a tower path is always `"self"`, a story `"self"`, `"lesson"` or without `"use"` for both | `knowledge-base`, flows; `guide-stories` §8h–8i |
| I5 | the tag list of a world: `get_knowledge_setup`, section `"tags"` (`ref`, `name`, `parents`, `level`, `towers`, `towersBelow`) | `guide-world-map` §5b |
| I6 | `"feedback": [{"id": "<feedback id>", "state": "done", "note": "…"}]` in the knowledge-base import — marks addressed feedback as done in the same write; `"state": "remove"` deletes an item that is no longer relevant | `knowledge-base` |
| I8 | drawing examples with "when to use" — suggestions, never templates | `guide-visuals` §9 |
| I12 | MCP tool `check_import(format, document)` — the app's import preview for every format, nothing written | the tool's own description |
| C2 | drawing only the chosen slice of a large world (tags) | `guide-world-map` §5b |
| L1 | layers: `episodes` (with `needs`, `introduces`), `worksheets` (laboratories), `media`; question keys `scope`, `owner`, `sigFigs`; checks `layer.*` (`classSessions` is a leftover, 1.15) | `knowledge-base`, section "Warstwy"; `guide-layers`; example `example-layers` |
