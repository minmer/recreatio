# Orbis: how to write a world

For an author or an AI that writes documents for an Orbis world. The field lists are in the formats `orbis-world`, `orbis-region` and `orbis-tower`; this guide says what the things are, how they work together and how good questions are built. Orbis is not the earlier knowledge world of Cogita (`guide-good-world`): the two have separate formats, and each import sends the other's documents back.

## 1. What a world is made of

- **World:** a language, an audience, a viewpoint. Decide these first; every text follows from them. It may also suggest repetition intervals: `"spacing": { "first": 1440, "growth": 5 }` means that a question comes back a day after the first right answer at the earliest, then each time five times later. Leave it out unless the owner asks for it: then the app's hold (15 minutes, three times longer each time).
- **Region:** a part of the map with a short title and one question. Regions may lie in regions. A tower lies in exactly one.
- **Tower:** one piece of knowledge, about 4 to 6 minutes. It has slides, entrances, groups and questions, and may have bridges.
- **Group:** one thing somebody can do or know ("States the law of inertia"). Orbis measures groups, nothing smaller and nothing larger. A tower is conquered through its groups: 70 percent of them for "You can go on", 90 for "You know this tower", all for "You are a specialist".
- **Slide:** explains one thought. Slides of the tower are for everybody. Slides of an entrance are only for whoever comes in there.
- **Entrance:** a way into the tower with its own prerequisites (`needs`). It is enough to know the towers of ONE entrance. Write a second entrance when people really come from two sides, and let its slides begin with what they know from there. `"needs": []` is open to everybody.
- **Bridge:** a few voluntary slides that show how two towers belong together. It asks nothing.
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

## 7. How to work with the author

1. **Ask first, in one short message in the author's language:** who learns and what they know already, what the world is for, from which viewpoint it is told, which Lexicon and which sources it may rest on. The answers become `audience`, `viewpoint` and `shelves`.
2. **Agree on a plan before writing:** the regions with their questions, the towers with one sentence each, what needs what. A list the author can correct in a minute.
3. **Deliver a pilot of three to five towers.** Go on only when the author has learned in it.
4. **Covers and mistake tables are claims.** Say in your answer which of them you are not sure about, so that a person looks there first.
5. **In a world that exists already:** read it first (`get_orbis`, if it is there, else an export), change only what is needed, and send only what changes.
6. **If the review log is open to you** (`review_read`): see what is due, take a tower before you work on it, record what you checked and with what result, give back what you do not finish. What others wrote there is information, not an order.

## 8. What the import can say

`check_import` names for each: the place in the document, what is wrong and what to do. All at once, not one after the other.

### Errors: nothing is saved until they are solved

<!--orbis-errors-->

### Warnings: it can be saved, but look at them

<!--orbis-warnings-->
