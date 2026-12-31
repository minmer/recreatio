# Orbis: filters

Decisions of the owner, 2026-12-31. They belong to ORBIS-ORDER.md and add to it; everything there that is not named here stays. Things marked **(idea)** are suggestions, not decisions: take a better way if you find one, and say so. This file gives no permission to push, deploy or publish.

## 1. What it is for

One large world holds everything: mathematics, geography, history, and also things outside school, such as how aeroplanes fly, how a tram network is planned, or the history of one village near Kraków. Somebody who opens it must not be frightened by its size. They choose what concerns them, see that much of it, and see that more is waiting.

Examples the result has to serve:

| Learner | What they choose |
| --- | --- |
| Anna, learns at home | mathematics up to class 7, geography and history up to class 5 |
| Jan, class 5, lives near Kraków | all subjects up to class 5, and "Małopolska" |
| Ola, class 5, loves aeroplanes | class 5, and "How aeroplanes fly", with exactly the pieces of mathematics and physics it needs |
| A grown-up who is just curious | only "Knots", nothing from school |

## 2. Words

- **Filter:** a choice inside ONE world. New, this file.
- **World on a world:** what the code calls a layer: a collection in an area of its own that lies on a base. It exists and stays as it is.
- **Area:** a place with a key. It is neither of the two.

The owner calls the first one a layer when he speaks. In the app and in the code the two need different names, so that nobody mixes them up. **(idea)** Polish "Zakres", German "Auswahl", English "Scope".

Two views that contradict each other (Catholic and Protestant theology, two ways of telling history) are never filters. Each is a world of its own on a common base, consistent in itself.

## 3. The rules

1. **First the world, then the filters.** The world is built whole, without thinking about classes. Filters are laid over it afterwards. A world without filters works exactly as today.
2. **A filter only switches on.** It is a plain list of what is there. It never takes away, never changes and never contains anything itself.
3. **It counts questions.** A question is on or not. A group is there when at least one of its questions is on, a tower when at least one of its groups is there.
4. **Several filters together:** on is whatever at least one of them switches on. Two filters may switch on the same question. It is still one question with one history of answers.
   A filter changes only what is shown. What somebody knows, what a question covers and what a tower needs is always computed over the whole world.
5. **Chosen subject by subject, in steps.** Mathematics can stand at class 7 while geography stands at class 5. Within one subject a step contains all steps below it: whoever chooses class 7 in physics has class 6 too. A higher step without the lower ones cannot be chosen. The learner can change it at any time, and nothing they learned is lost.
6. **A region in which nothing is on stays on the map, grey.** It can be opened. It then says that nothing is chosen here yet and which filters would bring something, and how much. One press switches one on.
7. **Laboratories need no filter.** They open by themselves when their prerequisites are met. Stories have rules of their own. Both do not exist in Orbis yet: only keep the way free.

### A tower of which only a part is on

8. It can be conquered as far as it is there. The levels 1, 2 and 3 count the groups that are on.
9. Everybody sees that it is not whole yet: what is still missing, and where it comes from. **(idea)** An unfinished tower with scaffolding, and "2 of 5, the rest comes in class 7".
10. It is completely conquered only with all of its groups.

### Prerequisites

11. **Prerequisites stay between whole towers.** They are not written between groups.
    - **They always hold,** also when the needed tower is not chosen. The learner is told which tower has to be conquered first and can go straight to it.
    - **Additions are the opposite.** What another filter adds to a tower, for example a question that mathematics of class 8 brings into a tower of physics, is neither offered nor mentioned until that filter is chosen. Then it is simply there.
12. **Whoever makes a filter has to cut it so that a tower that others need is never on only in part.** If it happens, the tower usually has to be divided into two.
13. **If it happens all the same, the part that is on is enough.** Nobody gets stuck. The author is told and finds it in a list of things to put right.

### Size

14. **In the whole world, without a filter, a tower takes about 5 to 10 minutes.** This replaces "about 4 to 6 minutes" in the guide and wherever the import measures it. The size is judged in the whole world, never in a filter.

## 4. What has to be solved

These follow from the rules and have no answer yet. Find a good one for each. Where it changes what a learner sees, show it to the owner on your page with your recommendation, choose the careful way and go on.

**a) What an open tower needs and nobody chose.** The owner asked for the best solution. Build it like this and show it to him on your page; he can still change it. Nothing is ever taken as known in silence, and nobody gets stuck:

| The tower that is needed | What happens |
| --- | --- |
| is on | the normal case |
| is not on, and belongs to the same class or a lower one | It comes along by itself: only this tower and what it needs in turn, not the whole class. It is marked "needed for physics". |
| is not on, and belongs to a higher class than the tower that needs it | The tower that needs it waits. It stands there as an outline and says "comes with mathematics, class 8". It locks nothing else and does not count in the progress of physics. One press goes to the tower that is missing, another chooses the whole step. |
| is needed by a filter without a class, for example the aeroplanes | Everything it needs comes along, whatever class it belongs to. |

- So physics of class 7 may hold a tower for those who are ahead in mathematics. The others see that it waits and lose nothing.
- "Belongs to a class" means the lowest step in which it is on, within the same curriculum. What belongs to no filter at all comes along and is reported to the author.
- A tower that is on only in part stays as it is, by rule 13.
- A question that needs something higher (4f) waits in the same way, not the whole tower.
- The check lists every tower that waits for a higher class: either it is meant for those who are ahead, or it was cut wrongly.
- **(idea)** Somebody who starts in class 7 does not have to go through classes 4 to 6 step by step. The lower classes are offered as something to conquer quickly in the arena, with the questions that prove most at once.

**b) Going up a class.** Somebody conquered a tower with 2 of 5 groups and now switches on class 7. The tower has not fallen, it has grown. A win is stored and never taken back, so it has to say for which groups it counted. Towers above that are conquered already stay. Those that are not yet conquered must not be locked by the growing; **(idea)** as with a fallen tower, the app only recommends to finish it first.

**c) Steps of one subject.** Filters that belong together (one subject, several steps) are chosen as one thing with a step, not as eight separate switches. They need an order that the author gives once.

**d) Two curricula at the same time.** In Poland a new core curriculum has applied since September 2026, in primary school first in classes 1 and 4, and it moves up year by year. Until then the older classes follow the one of 2017. The subjects differ too: the new one has "przyroda" in classes 4 to 6, the old one biology and geography from class 5. So the same class can need two filters, and a filter says which curriculum and which year it follows. The regions of the world follow the knowledge, never the school subjects.

**e) Explanations.** A tower of which only two groups are on must not explain at length what it does not ask, and it must explain everything that it asks. **(idea)** A slide can say which groups it belongs to. A slide that says nothing is for everybody.

**f) Questions that need more than is on.** A question that is on may cover a group that is not. Then it asks for something this learner never met. Also a question that stands directly in two towers can bring in a second tower that nobody wanted. The check has to find both.

**g) What is hidden keeps counting.** A right answer may prove something in a group that is not on. It is kept. When the learner later widens the choice, that knowledge is already there. Nothing hidden may show itself by a warning, a repetition or a number before that.

**h) Repetition and progress.** Repetitions ask only what is on. The progress of a filter ("class 5: 40 of 60 towers") counts only its own part, so that the aeroplanes do not make class 5 harder.

**i) New questions.** An author adds a question to a tower that a filter contains as a whole. Is it on? **(idea)** Yes, if the filter names the whole tower or region; no, if it names single questions. The author sees what joined by itself.

**j) Who makes a filter.** The author makes filters for a world, and everybody who may read the world sees them. A learner can make one for themselves, for example out of a goal. Whoever leads a class can recommend filters to it, and the pupil may go beyond them. **(idea)** Own filters are exported and imported as JSON, like the setups of the laboratories.

**k) A world on a world.** Its filters may contain things of its base. A base knows nothing of the filters above it, and a filter never shows somebody a thing they may not read.

## 5. Writing filters

- They are described in a format of their own, with export, import, preview, `check_import`, example and guide, from one source as for all other formats. An AI must be able to write the filters of a whole curriculum.
- Short to write: a whole region, a tower, a group or a single question, and exceptions from it. What counts in the end are the questions.
- The membership stands in one place only, not in the filter and in the tower as well.
- A filter has a name, a title, one sentence for whom it is, and, if it belongs to a curriculum, which one, which subject and which class.
- Large worlds: filters come region by region, like the rest. Changing one filter does not send the world again.

**The check says for every filter** (errors only where nothing could be learned; otherwise warnings with a list):

- a tower that others need and that is on only in part (rule 12)
- a prerequisite that is not on: what came along because of it, and what waits for a higher class (4a)
- a group that is on without an independent question, so that it can never be shown (compare D45)
- questions that cover something that is not on (4f)
- how many minutes and towers it holds, by region
- what belongs to no filter at all, as information, not as a mistake

## 6. The screens

- **Choosing** comes before the world opens and must be possible for an eleven-year-old on a phone. The direction agreed with the owner: a short list of subjects, each with one slider "up to class …"; below it extras to tick (Małopolska, aeroplanes); beside it the map, which changes at once with every move. What comes along because it is needed lights up with its reason. At the end one sentence: "140 towers, you already have 60." A sensible proposal is there from the start. A world without filters asks nothing.
- **The map** shows calmly what is mine, what is unfinished and what is grey. The three must be told apart without colour alone, also on the smallest zoom.
- **Afterwards** the choice is found in one obvious place, with what each filter brings and how far I am.
- No numbers that frighten: what is not chosen is an invitation, never a backlog.

## 7. Limits

- Answers, wins and goals that exist stay valid and mean the same as before as long as no filter is chosen. Nobody loses anything by switching a filter on or off.
- Loading stays as it is: the frame first, content only on entering. Opening a world with filters loads no contents. It stays fast with 100,000 towers and with 50 filters; measure it as you measured the world.
- The choice of a learner is personal. It lies with their goals, sealed in their own area; for somebody with a link or a place in a class where their progress lies; for a visitor in the browser, for this visit.
- Everything an AI reads stays read-only.
- Science and Chemia stay untouched.
- If the database is needed, only adding, prepared for the owner. If it works without, better.

- A second, sober way of showing the same world is planned (a study plan with subjects, topics, progress and "for today", without 3D, animations and the words of the game), for people who prefer it. Do not build it now. Keep rules and texts of the filters free of the map, so that both can use them.

## 8. Proof

- An invented world with two subjects, classes 4 to 8 in both curricula, "Małopolska" and "aeroplanes", and the four learners of section 1. Each reaches the end of what they chose without getting stuck. One tower of physics, class 7, needs mathematics of class 8: Anna, who is at class 7 in mathematics, sees it wait, and it opens when she goes to 8.
- Compared with a slow and simple calculation: random worlds, random filters switched on and off in any order. The state depends only on the answers and on what is on, never on the order of switching.
- No filter: exactly the same numbers as before, over a year of invented answers.
- Class 5 to class 7 with a tower that grows; a filter with every mistake of section 5; a phone and a computer; one device offline.

## 9. Order of work

1. A short page for the owner: how choosing looks, how an unfinished tower, a waiting tower and a grey region look, and your answers to section 4. Not more than he can read in ten minutes.
2. Go on at once with what is decided: the rules in the core, the format, the check.
3. The screens after his yes to the look.
4. Guide and format texts, so that another AI can write filters.
