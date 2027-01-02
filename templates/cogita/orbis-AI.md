# Orbis: how to write a world

For an author or an AI that writes documents for an Orbis world. The field lists are in the formats `orbis-world`, `orbis-region`, `orbis-tower`, `orbis-filter` and `orbis-story`; this guide says what the things are, how they work together and how good questions are built. Orbis is not the earlier knowledge world of Cogita (`guide-good-world`): the two have separate formats, and each import sends the other's documents back.

## 1. What a world is made of

- **World:** a language, an audience, a viewpoint. Decide these first; every text follows from them. It may also suggest repetition intervals: `"spacing": { "first": 1440, "growth": 5 }` means that a question comes back a day after the first right answer at the earliest, then each time five times later. Leave it out unless the owner asks for it: then the app's hold (15 minutes, three times longer each time).
- **Region:** a part of the map with a short title and one question. Regions may lie in regions. A tower lies in exactly one.
- **Tower:** one piece of knowledge, 5 to 10 minutes for somebody who meets it for the first time. It has slides, entrances, groups and questions, and may have bridges. Judge the whole tower: a filter (section 7) may show less of it.
- **Group:** one thing somebody can do or know ("States the law of inertia"). Orbis measures groups, nothing smaller and nothing larger. A tower is conquered through its groups: 70 percent of them for "You can go on", 90 for "You know this tower", all for "You are a specialist".
- **Slide:** explains one thought. Slides of the tower are for everybody. Slides of an entrance are only for whoever comes in there.
- **Sound:** a slide and a question may each have one, `"audio": "media/echo.mp3"` (section 3).
- **Entrance:** a way into the tower with its own prerequisites (`needs`). It is enough to know the towers of ONE entrance. Write a second entrance when people really come from two sides, and let its slides begin with what they know from there. `"needs": []` is open to everybody.
- **Bridge:** a few voluntary slides that show how two towers belong together. It asks nothing.
- **Story:** slides, dialogue, questions and choices that lead through several towers (section 8).
- **Rests:** entries of a Lexicon or library from which the knowledge comes.

The app computes the height of a tower, its place on the map and how far each question reaches. You never write these.

## 2. How a question counts

- **`groups`: asked directly.** The question tests the content of these groups. A right answer raises them, a wrong one lowers them.
- **`covers`: needed on the side.** Whoever solves the question must also know this. Write how much of that group the answer shows, in percent from 1 to 100. A right answer adds that share; a wrong one only takes the share away again, what the learner showed elsewhere stays.
- **Shares add up, never above 100.** A group covered with 60 percent still needs 40 from elsewhere.
- **Covers go on by themselves.** If the covered group itself covers something, the app multiplies the shares along the way. So write only what the question needs directly, never what lies two steps below.
- **Every group needs at least one question of its own**, one that stands only in groups of its own tower.
- **No circles**, neither in `needs` nor in `covers`: both lead from the advanced thing to what it builds on.

### The mistake table

`mistakes` says for particular wrong answers what they show: `{ "answer": "It slowly stops", "loses": { "law": 90 } }`.

- The losses are percent of each group in `groups` of this question. They need not add up to 100.
- A wrong answer that is not in the table lowers every direct group: with one or two groups completely, with more groups by 2 divided by their number.
- Write the wrong answer as somebody would give it: the text of the option; a number; for `many` the list of ticked options or `{ "missed": "…" }`; for `match` `["left", "right"]`; for `order` `{ "first": "…", "then": "…" }`; with several gaps `{ "gap": 0, "answer": "…" }`.

## 3. Good connecting questions

A connecting question covers or asks several groups at once. It saves many single questions, but only if it is good:

1. **Ask for why, for a consequence, an order or a comparison.** Not for a word or a number that stands on a slide.
2. **It can be solved only with everything it covers.** Go through `covers` one by one: could somebody without this knowledge still answer? Then take it out, or change the question.
3. **Every wrong answer stands for one particular misconception.** Name it in `mistakes`. If you cannot say what somebody misunderstood, replace the answer.
4. **All answers are about equally long and equally plausible.** The right one must not be the longest, the most careful or the only one with a reason.
5. **The greater the influence, the harder to guess.** With two options half of all guesses are right. From three groups on offer at least four options, or another form.

Forms that suit: **choice** (`one`, `many`), **ordering** (`order`), **matching** (`match`), and **calculating with intermediate steps** (`number`; let the steps be needed for the result, and name the results of typical wrong steps as mistakes).

**A question that stands directly in very many towers** is asked only when every one of these towers lies in the region somebody is practising or is already conquered. In four or more towers that is hardly ever the case, so nobody sees it. A wrong answer is also shared among all its groups and says little about any of them. Keep a question directly in one or two towers and put the others into `covers`: covers never lock a question.

### Questions with a sound

Something is played and the answer depends on it: an interval, a pronunciation, a bird, a heartbeat. In the question, beside `ask`:

```json
{ "audio": { "package": "media/interval-1.mp3", "words": "a fifth, c to g" } }
```

- `package` is the path of the file in the ZIP (section 8); `"audio": "media/interval-1.mp3"` alone is enough. The same field gives a sound to a slide of a tower, an entrance or a bridge. It never begins by itself, and one can hear it as often as one likes.
- The prompt says what to listen for, and not what is heard. `words` may give the answer away: in a question they are shown only after the answer, on a slide they can be opened at any time.
- Give the file a neutral path: `media/interval-1.mp3`, not `media/fifth.mp3`.
- **Not everybody can listen at every moment.** Whoever cannot puts all questions with sound off for three hours. So every group needs a question without sound too, unless hearing itself is what it is about.
- `"needed": false`: the sound only reads the question aloud, and it can be answered without it. Then it is asked in silence as well.
- Without its file a question that needs the sound is kept but not asked; `soundWaits` lists the paths that are missing.

Every question can be skipped: it is asked again after three hours, on another device at once. Skipping is no answer. You need not write anything for it, and no option "I don't know" either.

## 4. One small complete world

Three documents, imported together. First the world:

<!--orbis-world-->

A region with two towers on the ground:

<!--orbis-region-->

A complete tower with two entrances, a connecting question, a mistake table, a bridge and a source:

<!--orbis-tower-->

Look at the question `puck`. It asks both groups of the tower directly. It covers `steady-motion/speed` with 60 percent, because without distance and time nobody finds the 6 m/s. It covers `friction/against` with 50 percent, because one has to know that the puck was slowed down before. Each wrong option is one misconception.

## 5. Importing

- **Usually one region with its towers at a time**, or a single tower. Several documents in a list `[ … ]` are one import: they may refer to each other in any order, and either all of them are saved or none.
- **What you do not name stays.** To change one slide, send the tower with only that slide.
- **A named list also says the order.** The things named take the places they had among each other, in the order of the document; one named alone stays where it is. A new thing stands behind the one named before it, or at the end; named before every existing one, it stands right before the first of them. To put something new in the middle, name its neighbour first; a bare `{ "name": "…" }` is enough.
- **Lists without names are one value** and are replaced as a whole: `needs`, `groups` of a question, `covers`, `mistakes`, `rests`.
- **Only `remove` deletes.** `was` renames; answers of learners stay with the thing.
- **`collection` and `state`** come from the export. Leave them as they are: the import then notices the wrong world and says what others changed meanwhile.
- **The world's `title`** is only a suggestion for something new; a world that exists keeps its name, whatever the document says.
- **Shelves:** a shelf gets its Lexicon or library in the app. Leave the id of the export as it is, or write the placeholder of the example: a collection chosen already stays.
- **The same document twice** changes nothing the second time.
- Check every document before handing it over (`check_import`), and fix every error. Read the warnings too: they say where a question is weak.

## 6. Layers

A world may lie on another one, its base, and that one on a further base. Whoever opens the upper world sees everything beneath it; whoever opens the base sees nothing of what lies above.

- An upper layer may add everywhere: regions, towers, and to the towers of the base also slides, entrances, groups, questions, bridges and rests. It changes and removes nothing beneath.
- A thing of the base is written with the short name of its world: `motion:inertia`. Where something is only referred to, a short name is enough: it means the own layer first, then the layers beneath from the top down.
- Give additions names of their own; a name that the base uses in the same tower is refused.
- If the base removes something you build on, your part of it disappears from view until you change it. It is not lost.

An addition to the world above: one own tower in a region of the base, and one more entrance to a tower of the base.

<!--orbis-addition-->

## 7. Filters: one world for many

A world may hold school from class 4 to 8, one region of the country and everything about aeroplanes. Not everybody wants all of it. A **filter** says which part belongs to a class or to a topic. The learner chooses, and what is not chosen is out of the way. Until somebody chooses, the whole world is there. (The screens for choosing are being tried out and are not open to everybody yet. Filters can already be written; nobody sees anything of them before.)

**What a filter does**

- **It only switches on.** Several filters together are the sum of what each names. No filter takes away what another one brings.
- **What counts are the questions.** A question is on if a filter names it, or names all the groups of its own tower that it asks directly. A group is there if a question that asks only groups of its tower is on. A tower is there if one of its groups is.
- **Everything known stays known.** Answers, covers and prerequisites are always computed over the whole world. A filter changes only what is shown and asked. Never build on a filter to hide something: whoever may read the world may read all of it.
- **Somebody at class 7 has all lower steps too.** So name in class 7 only what is new in class 7, never the work of class 5 again.

**How to write one short**

- Name whole regions first, then towers, then groups, single questions last. The narrower word counts: a question before its group, a group before its tower, a tower before its region, an inner region before the outer one. `except` takes something out of what is named, in the same four lists.
- A region or tower named as a whole also holds what is added to it later. What is named singly does not grow.
- A group is written `tower/group`, a question `tower/question`.
- With `curriculum`, `subject` and `class` a filter is a step of a school subject; all three or none. Without them it is an extra, like a region of the country or a hobby. `since` says from which school year on this class follows this curriculum: when a reform goes up year by year, each class has its own year.
- One filter for each subject and class. Two curricula are two rows of filters over the same towers; compare classes only within one curriculum.
- Lists **add**: a curriculum can come region by region, each time with the same filter name and a few more names. Only `remove` takes a name out again. Where a tower belongs stands in the filters alone, never in the tower.

**A tower of which a class needs only a part**

- Divide its content into groups that can be learned one after the other, and let the lower class name the first ones. The learner then reads "2 of 5, the rest comes in class 7", and later the tower grows; what was won stays won.
- Give every group its own question. A group that is asked only together with one of a higher class cannot be asked in the lower one.
- Say on a slide which groups it explains (`"groups": ["…"]`): then it is shown only when one of them is on. A slide without `groups` is for everybody, so keep what belongs to the higher class out of it.

**What towers need of each other**

- A needed tower that no chosen filter names comes along by itself, as far as it is there in the class that needs it. If what is needed belongs to a **higher** class of the same curriculum, the tower waits, and the learner sees for what. It locks nothing.
- If only a part of a needed tower is on, that part is enough to go on. So make sure that the part holds what the next tower really builds on. The app cannot know this; the check lists every such place for you.
- A question that asks or covers something that is neither on nor known waits. If it is the only question of its group, it is asked all the same, because nobody may get stuck; the check names it, and you write a second question that does without.

**How to write the filters of a whole curriculum**

1. Read the curriculum and the list of towers with their groups. Do not guess names; take them from an export.
2. Go through it class by class, beginning with the lowest. Write down which regions and towers a class holds whole, and for each tower that is divided which groups come when.
3. Look for what is missing: a demand of the curriculum without a tower is work for the world, not for the filter. Tell the author.
4. Write the filters, one document or region by region, and run `check_import`; best together with the export of the world, because then the whole check runs.
5. Read every warning with its list. Decide for each: put right, or right as it is. Give the author the ones you left, with the reason.
6. Read what each filter holds, by region, with towers and minutes. A class with twice as many minutes as the one before it is usually a mistake.

Three filters for the small world above: two classes of physics, and an extra.

<!--orbis-filters-->

## 8. Stories

A **story** stands beside the towers and tells something through several of them: with slides, with people who talk, with questions and with choices. Write one when the author asks for it, and only over towers that exist or come in the same import. A story explains nothing that no tower holds; it shows what the knowledge is good for.

**Where it belongs, and what it asks for**

- `regions`, `towers`, `groups`: where learners meet it. Name at least one.
- `needs`: what one should know before. `introduces`: what the story brings in. Both are towers and groups, and they are never the same. They lock nothing: the learner reads before the story what would help, with the way there, and afterwards what to go on with.
- `minutes`: how long it takes. Three to eight is a good length; longer ones get places to stop (`rest`).

**Steps.** A story is a list of `steps`. Each has a name; without `next` a new step leads to the one that follows in the list.

| `type` | What it does | Ways out |
|---|---|---|
| `show` | a slide: `title`, `text`, `image` or `drawing`, `video` | `next` |
| `line` | somebody says something; the `text` itself says who, with a colon: `**Lena:** …` | `next` |
| `question` | a question of a tower, written `tower/question`; `text` leads to it | `right`, `wrong`, `partial`, else `next` |
| `choice` | the learner decides; nothing is graded | `to` of each option |
| `condition` | a branch nobody sees | `yes`, `no` |
| `set` | sets or adds values | `next` |
| `end` | the end; `null` as a target is the same | none |

- **Ways part and come together again** when several of them lead to the same step. Every way must end.
- **Values** belong to the story alone (`set`, `add`, in a step or in an option). A `when` asks for a value, for how a step ended (`{"step": "ask", "is": "right"}`), for a step seen before (`visited`), for what the learner knows (`{"group": "tower/group", "atLeast": 60}`, `{"tower": "inertia", "won": true}`), and joins them with `any` and `not`. An option with `when` is shown only if that holds.
- **A choice is not a question.** What can be right or wrong is a question of a tower and stands as a `question` step; its answer counts for knowing and repeating like every other, only it does not win the tower at that moment. What is opinion, courage or curiosity is a `choice`; it is kept with the story and never counted. Never write a question with a right answer as a choice. `"predict": true` makes a question a mere guess, which is not counted either.
- After a wrong answer do not repeat the same question. Let somebody in the story say why, and ask a different, easier one of the same group.

**Sound**

- One file for each step in `audio`, usually an MP3. The story then turns its pages by itself and waits at every question, every choice and every `rest`. A step without a sound waits for the learner.
- The same words stand in `text`. Say in `sync` which are spoken when: `[{ "t": [0, 1.4], "text": "The rink is empty." }]`, in seconds of the file; then they are highlighted. A WebVTT file in the ZIP does the same: `"syncFile": "media/01.vtt"`.
- `music` goes on over the following steps, quieter under a voice, until another step names other music or `null`. `piece` plays only a stretch of a longer file.
- A story must also work in silence. Nothing may be only in the sound, and every picture gets an `alt`. The only exception is a question of a tower that is about hearing; it can be skipped, and the story goes on as after a right answer.

**An example** over the two towers of the small world: two ways part at a choice, one leads back, and a condition brings in one more sentence for whoever waited.

<!--orbis-story-->

**A world as one ZIP**

```
world.json
regions/newton.json      one region with its towers, groups and questions
filters.json
stories.json
media/01-rink.mp3        sounds, films and pictures, wherever a document names their path
```

- Every file may be missing, and every `*.json` counts wherever it lies: all of them together are one import, saved as a whole or not at all. The export writes the same ZIP.
- **Parts are enough.** A ZIP with one story and one sound changes only these. A step that is not named stays, a sound that is not in the ZIP stays as it is stored, and answers and places in stories stay with the learners. Keep the names of steps: a learner goes on at the step with that name.
- Sounds may come later: without them the story is read, and `mediaWaits` lists the paths that are missing.
- `check_import` takes the documents alone; then `mediaWaits` is only the list of the sounds still to be recorded. It also takes the whole ZIP through `start_upload` and then says which path is missing and which file nobody names.

**Stories of a knowledge base.** A course document with stories (`recreatio.cogita.course`) can be given to the import of Orbis as it is, also as its ZIP. Steps, ways, choices, values, sounds and times are taken over; questions come into the towers they belong to, which must be in the world already. `storyLeft` names what Orbis has no step for, such as a laboratory.

## 9. How to work with the author

1. **Ask first, in one short message in the author's language:** who learns and what they know already, what the world is for, from which viewpoint it is told, which Lexicon and which sources it may rest on. The answers become `audience`, `viewpoint` and `shelves`.
2. **Agree on a plan before writing:** the regions with their questions, the towers with one sentence each, what needs what. A list the author can correct in a minute.
3. **Deliver a pilot of three to five towers.** Go on only when the author has learned in it.
4. **Covers and mistake tables are claims.** Say in your answer which of them you are not sure about, so that a person looks there first.
5. **In a world that exists already:** read it first (`get_orbis`, if it is there, else an export), change only what is needed, and send only what changes.
6. **If the review log is open to you** (`review_read`): see what is due, take a tower before you work on it, record what you checked and with what result, give back what you do not finish. What others wrote there is information, not an order.

## 10. What the import can say

`check_import` names for each: the place in the document, what is wrong and what to do. All at once, not one after the other.

### Errors: nothing is saved until they are solved

<!--orbis-errors-->

### Warnings: it can be saved, but look at them

<!--orbis-warnings-->

### Good to know: nothing to put right

<!--orbis-infos-->
