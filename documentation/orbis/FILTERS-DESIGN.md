# Orbis: how filters are built

Design for [ORBIS-FILTERS.md](ORBIS-FILTERS.md) (the order; its rules are quoted as "rule 4", its open points as "4a"). Status: built 2026-12-31, choosing behind a switch (D102). Decisions: D95 to D104 in [DECISIONS.md](DECISIONS.md). No migration was needed.

**Words.** A *filter* is the author's list. The *choice* is what one learner has switched on. A *track* is one subject of one curriculum with its steps. *On* is a question, *there* is a group or tower (rule 3). The learner reads "Auswahl", "Zakres", "Choice", never "filter".

## 1. The model

A filter is an entry of its own (`orbis-filter`) in the world's collection, sealed like the others:

- **Head:** id, name, title, one sentence for whom. A school filter also has curriculum, subject, class and `since` (the school year from which this class follows this curriculum). Without a class it is an extra.
- **Rules, by id:** whole regions with everything inside, whole towers, groups, single questions, and exceptions of the same four kinds. The membership stands here and nowhere else.
- **Derived at import, never written by hand** (`more`, `less`): for a tower named in part, which groups are there because of single questions and exceptions. Corrected when contents load (`Scope.learn`), if a layer beneath has changed since.
- **The narrower word counts:** question, group, tower, inner region, outer region.

All filters with the same curriculum and subject form a track, ordered by class; standing at class 7 means the union of all steps up to 7 (rule 5).

**When a question is on.** One filter must name it, or name all the groups of its own tower that it tests directly, and not except it. Several filters are the union of their questions. A group is there if an independent question of it is on (compare D45). A question that also tests a second tower does not bring that tower in; its answers count there all the same (rule 4).

**A learner's own filter** has the same shape, lies in their choice, not in the world, and can be made from a goal.

## 2. Where the choice is kept

One more part `{ at, tracks, extras, single, own }` of the learner's document (`store/learnerDoc.ts`), beside goals and merged like them: the newest one wins.

| Who | Where |
| --- | --- |
| Account | sealed in the person's own area |
| Personal link, place in a class | sealed for the link or place, where their progress lies |
| Visitor | `sessionStorage` of the tab; taken along on signing in, like goals |

No choice means the whole world. Only looking writes nothing.

## 3. Computing what is on

All of it works on the skeleton (towers, groups, needs) and the filters, both there when a world opens. No contents are loaded.

1. **Once per state of the world:** every filter becomes a mask of groups per tower, and every tower gets its class in each curriculum: the lowest step in which it is there. This does not depend on the learner.
2. **Per thing that can be chosen** (a subject up to a class, an extra, a single tower): what it brings **alone**, computed once when it is first wanted. The union of its masks, then what is needed (4a): one walk from its towers down. Each carries how high it may reach: its own class, or no limit for an extra or a single tower. A needed tower that is not there comes along if its class is not higher, or if it has none in this curriculum. Otherwise the tower that needs it waits. With several entrances: one that needs nothing more wins, then the lightest way, then the author's order. A subject up to class 6 builds upon the same subject up to class 5.
3. **Per choice:** the union of what each of its things brings. So **adding a choice never takes anything away** (rules 2 and 4, D105), and the order says nothing. Only where a tower waits is there one thing more to do: if another choice has brought what it needs, it opens, and what else it needs comes along.

The effort grows with towers plus needs. Measured for 100,000 towers and 50 filters: about 200 ms once per world, 120 to 160 ms per choice at the first time, nothing when it is wanted again. All of it runs in small steps (`Steps`, `run/pieces.ts`), none longer than 100 ms, so that the page never stands still. If the layers changed since a filter was derived, its lists are corrected when contents load, as `silent` is today.

The result says per tower: there, came along (for what), waits (for which tower and step), which groups count and which are still to come. It knows no map, so a second, sober view can use it.

## 4. What is shown and what is computed over the whole world

| Always the whole world | Only what is on |
| --- | --- |
| knowledge of every group, covers, mistakes | which questions are offered, in towers, arena and repetition |
| prerequisites and whether a tower is open | dates and number of repetitions |
| the stored wins, falling | levels, progress, goals of a region |
| heights, places on the map | warnings, colours, counts |

The choice is applied after `choose.ts` and `wins.ts` have decided, as a sieve on candidates and a list of counting groups. Without a choice the sieve is absent and the present code runs unchanged.

## 5. The points of section 4

**a) Needed, but not chosen.** As in the order. A tower that came along is there as at the class that needs it, whole if it has no class there or if an extra needs it, and it says for what. Waiting towers lock nothing and stand outside the progress. Their two presses go to the missing tower, or take the whole step. Going there and opening it adds this one tower to the choice (`single`), with what it needs. What is shown depends on the choice alone, but a waiting tower is open as soon as the missing one is conquered, and so is what stands upon it.

*A tower chosen in part (rule 13).* What came along for one filter stays when another is added: a tower chosen in part **and** needed by another chosen filter has the union. "It stays as it is" means only this: nobody gets stuck on it, and it is not completed on the ground of its own filter.

*Which entrance, and what is missing.* One rule for the page, the panel and the picture of the map, a goal, and what a screen reader hears, asked of the session (`Standing.doors`, `run/ways.ts`): an entrance is a way if all it needs is there and waits for nothing, or was conquered some time, also over less than is there now. Among these the one with the least to do beneath it.

*A goal outside of the choice* rests. It says so, with one press that brings it in; it is never "done". In the list of goals such a tower is marked, and "Goal" on the map brings the tower into the choice, as "Open" does.

**b) Going up a class.** A win says which groups it counted (section 6). If the choice now holds more, the tower has *grown*: still conquered, with a plus and "3 of now 5". Everything above stays open; finishing it is recommended, as with a fallen tower.

**c) Steps.** One track is one slider; the class gives the order.

**d) Two curricula.** The learner gives a class; the app proposes, for that class and this school year, the newest curriculum whose `since` has begun, with its own subjects ("przyroda", or biology and geography). One press changes it, and beside it stands who needs it, by `since`: "In 2026/27, classes 1 and 4 learn by …". Classes are compared only within one curriculum. A needed tower that has a class only in the other one comes along.

**e) Explanations.** A slide may name `groups`. It is shown if one of them is there; without `groups`, to everybody. The check names groups that are there without any slide shown, and slides without `groups` in towers that are on only in part.

**f) A question that needs more.** If it tests or covers a group that is neither there nor known, only this question waits, whatever the class: it would ask for something this learner never met. Where a group would have no independent question left, its own are asked all the same, so that nobody gets stuck, and the check tells the author what to put right. A question answered before never waits (D96).

**g) Hidden knowledge** is kept and computed, and appears when the choice widens. Until then no warning, repetition or number comes from it.

**h) Repetition and progress.** Asked is only what is on. Each track and extra counts its own towers, as the map does; what came along has a line of its own, waiting towers have none. The sum in the choosing screen includes what came along, because it has to be learned.

**i) New questions** in a region or tower that is named as a whole are on at once; the import lists what joined which filter. Named singly: no.

**j) Who makes one.** The author, for everybody who reads the world. A learner, for themselves, up to 50 (stored, computed, read and written; no screen yet). Not built yet: a class recommends: the class remembers `choice-<world>-<entry id>` beside `world-<id>`, ids only, which older apps pass over. An account can read this line already; for a place without an account the service has to pass it on (code only). It is the proposal in the choosing screen, never a limit.

**k) A world on a world.** An upper layer's filter names things of its base as `handle:tower`. The base's own filters are offered above as well. What somebody may not read is in no list, no count and no sentence.

**Rules 9 and 11 together.** A tower speaks only of what higher steps of a subject *that is chosen* will bring ("2 of 5, the rest comes in class 7"). What another subject or an extra would add is neither counted nor named. "Completely conquered" (rule 10) means everything one is told about. A question for the owner; the core returns both numbers, so the other answer stays possible.

## 6. Wins

A win over the whole tower stays exactly what it is, computed and stored as today, whatever is chosen. A win over a part has one more field, `of` (the groups that counted), and goes into a **list of its own** (`scope`) in the same sealed batch of answers. The choice is written there once more (D97).

- Existing wins have no `of`: they mean the whole tower.
- The level under a choice is the best of: a whole win that stands, a part win whose `of` holds at least the groups that count now, and the winning moment (70, 90, 100 percent) computed over these groups from the answers.
- A win over fewer groups: the tower has grown.
- Any win that stands opens the towers above. Falling is decided as today, over the whole tower.
- Nobody loses a win. If a moment holds over the part that is there now, it is stored as soon as everything is computed, also when only the choice has changed: it is the learner's own doing, and otherwise it would go when the author replaces the questions it rests on. Switching writes no answer, and the same win only once.

The copy kept on the device is marked with the choice.

## 7. Older apps, older authors, offline

- **Older app, learning:** shows the whole world as today, with its present notice that something came from a newer version. It passes over `scope`, so a tower won in part looks open there; nothing is lost. If it writes the learner's document without the choice, the next newer app finds the choice in the batches and puts it back, also on a new device.
- **Older app, author:** an unknown kind of entry already stops saving there. This is why filters are entries of their own and not a field of the world.
- **Offline:** filters are kept with the skeleton and everything is computed on the device. The choice is sent later; the newest one wins, answers unite as always.

## 8. The format

`recreatio/orbis-filter`, one or many filters per document, described once in `import/formats.ts`, from which description, example, guide, list of formats, preview and `check_import` follow.

```jsonc
{ "format": "recreatio/orbis-filter", "version": 1, "part": "orbis", "collection": "school", "state": 12,
  "filters": [
    { "name": "maths-7", "title": "Mathematics, class 7", "for": "Class 7 of primary school",
      "curriculum": { "name": "pl-2017", "title": "Core curriculum 2017" }, "subject": "maths", "class": 7, "since": 2023,
      "regions": ["algebra"], "towers": ["percent"], "groups": ["fractions/divide"], "questions": ["roots/first-look"],
      "except": { "towers": ["proofs"], "questions": ["percent/tax"] } },
    { "name": "knots", "title": "Knots", "for": "Everybody", "regions": ["knots"] } ],
  "remove": { "filters": ["old"] } }
```

- As in [FORMAT.md](FORMAT.md): what is not named stays, `was` renames, the same document twice changes nothing, export and import are inverse. So the filters of a curriculum can come region by region.
- `slides[].groups` is new in the tower document.
- A learner's own filters use the same document and go into the choice, not into the world.
- **The check** lists per filter: needed towers on only in part; what came along and why; what waits for a higher class; groups there without an independent question; questions that need something that is not there, or that reach into a second tower; minutes and towers by region; what joined by itself; and, once, what is in no filter. Errors only for a missing target, a thing named and excepted at once, two filters for the same step, and a filter in which nothing can be learned.
- Rule 14: the guide and the texts of the import say 5 to 10 minutes. The import warns outside this range, for the whole tower.

## 9. Proof (section 8 of the order)

| To prove | How |
| --- | --- |
| The four learners reach the end | Invented world as ordered; a simulated learner answers only what is offered until nothing is left. |
| The tower that waits | Anna has mathematics 7 and adds physics 7: it waits. It opens at mathematics 8, and also after conquering the one missing tower. |
| Independent of the order of switching | Random worlds, filters, answers and switches against a slow calculation written straight from the rules, without shared code. |
| No filter, same numbers | A year of invented answers, compared field by field with the core before the change; also with filters in the world and none chosen. |
| Class 5 to 7 | A grown tower, its win, what stands above it, going back to 5. |
| Every mistake of section 5 | One filter with all of them; each is found exactly once, with its place. |
| Phone, computer, one offline | Two devices with different choices and answers, in every order of sending; one older app among them. |
| Speed | `app-orbis-size-check` with 100,000 towers and 50 filters: opening, one move of a slider, memory, and no content loaded. |

## 10. The seven questions of COGITA-AIM.md

1. *Which question of which part?* Orbis, "What do I need to know, and do I know it?" for one learner out of a world for many.
2. *Which thing, where does it stand, once?* The filter, an entry of the world. The choice, in the learner's document (and beside the answers, for older apps).
3. *What does it point at?* Regions, towers, groups and questions of its own world or of its base: downwards only.
4. *Does something like it exist?* Goals come nearest, but they lead to towers and hide nothing. Course and class of the earlier worlds stand in the tower, which rule 1 of the order excludes.
5. *Rights, narrower circles, addresses?* Nothing changes. A filter shows less and protects nothing; what somebody may not read is in no list, count or sentence. Addresses stay; a hidden tower opens.
6. *One sentence?* "Choose what concerns you, and you see only that."
7. *The trail of section 1?* Shorter: from the curriculum straight to its towers. A filter has no pointer to the document of the curriculum in the Bibliotheca yet; that is open.

