# Cogita in order: menu, import, learning, teaching

Design for Part 3 of the night order (2026-12-26). The first part is for the owner: what, why, and what became of the old.
The second part ("For the builders") has the exact names, files, checks and the order of work.
State: **being built** (package 1 stands). Each builder changes the line in "State of the work" at the end when a package stands.

---

# For the owner

## 1. What Cogita is now

There are only four things to learn with: **towers**, **paths** (one tower each), **laboratories** and **stories**.
A **lesson** is a story played with a teacher. Everything else is either a tool for the author, or old.

Three people use it: somebody who **learns**, somebody who **teaches**, somebody who **writes**. Each sees only their own things.
Somebody who does all three changes sides with one tap and does not see twenty tabs at once.

## 2. The menu

Today a writer sees 9 tabs plus 9 under "More" in Learning, and 3 plus 5 in Knowledge. After the change:

| Who | Sees |
| --- | --- |
| **Learner** | World · Stories · Laboratories (only if there are any) · Reviews · My progress |
| **Teacher** (teacher mode on) | the same, and Lessons · Classes · Live |
| **Author** (may write), on the other side "Write" | Entries · Import · Suggestions · Set up |

- **World is the first page** of every base that has towers. A base of facts without towers starts with Reviews, and only there you find
  Order of learning, Flows, Card templates and the old map.
- **Teacher mode** is one switch: in the world's ☰ as today, and also under "More" in the menu. It is the same switch.
- **Import** has three tabs: *Import*, *To do* (with the world checks), *Look through* (all slides and questions, today "Overview").
- **Set up** is one page with a line for each thing: settings, kinds, forms, views, review plans, paths and flows, graphics, rewards, ways in
  from the Library, card templates.
- **Older** stands at the end of "More" and appears only where a base still has such things.
- On the phone the bar shows three entries and "More". Nothing scrolls sideways.

The whole menu stands in **one file** (`frontend/src/app/cogita/menu.ts`): a list with one line per entry. To move or rename something you
change one line there, and the word in the three language files.

**No address changes.** The words in the addresses stay as they are (`swiat`, `odcinki`, `sesje` …). Only the names and the places in the menu
change. So every link in a text, a page, a message or a bookmark still leads to the same thing. There is one new address, `lekcje` (Lessons).

## 3. Import: one page, from the file to the finished world

Today you see one long list, the harmless and the serious mixed, all changes switched off, and a button "accept all". So you press it blindly.

The new page goes from top to bottom:

1. **Choose the file.**
2. **What it does.** Four groups with their numbers: *new*, *changes* (old beside new), *is deleted*, *stays as it is*.
3. **What the checks say.** Serious things first. The app builds the world *as it would be after the import* in memory and checks that. It shows
   first what this file makes worse, then what this file repairs, and folded away what was there before.
4. **Take it over.** The button says exactly what happens: "Take over: 12 new, 120 changed, 2 deleted". Nothing is written before.
5. **What still has to be connected.** Missing pictures and sounds, sources in the Library, links to other worlds, answers to feedback.

"Accept all" is gone. In its place there are two kinds of change:

- **Plain changes** (a text is corrected, something is added): shown, switched on, and you can switch off each one.
- **Changes to look at** (something is deleted, a list becomes shorter, the right answer of a question changes, what a tower needs changes):
  the app does not decide. You choose *new* or *keep* for each, and the button waits until you did. For many of the same kind there is one
  choice for the group, after it has been opened.

The three rules stand where they matter: at *stays*: "A file only adds. What it does not name stays." At *deleted*: "Deleted because the file
says `null`." At a shorter list: "The file replaces the whole list. These are no longer in it: …".

## 4. How somebody goes through a world

One sentence rules everything: **at every moment there is one clear next step, and everything else stays free.** The map can already do that
(`nextStep.ts`). But only the map knows it. After a laboratory, after a story opened from the list, on the start page and in the class it was
missing. Now the same function speaks everywhere, with the same card: one sentence, one button, and "Choose something else".

- **First opening.** The card of the world says in one sentence what this world is, and "Start". Then the short tour, then two or three regions to
  choose from. Choosing a region (or a story) is the *goal*. It can be changed at any time.
- **Every later opening.** The same card says where you were: "Go on with the path to …", "3 towers are fading: a short round", or the next tower
  of your goal. One tap leads right there. The map opens with the second button.
- **Arena → path → arena.** Who does not win gets the path to this tower; at its end stands the arena again.
- **Path → world.** A path left in the middle is offered again as the next step. Today it is forgotten there.
- **Story → arena → story.** What the story introduced can be asked after it (optional), then the next step.
- **Laboratory → world.** After "What I built and one solution" comes the next step.
- **Review.** Not a list of plans of the author any more, but: these regions are fading, this many towers, "Start a round".
- **What do I know?** *My progress*, and the same colours on the map. One measure everywhere: 100 % and more is firm, 10 to 100 % is due, below
  10 % is not known.

## 5. Prepared: one tap when it begins

- **Learner:** chooses the goal at home, and "Keep on this device" if there is no network on the way. After that the card needs one tap.
- **Teacher:** *Lessons → Prepare*: which story, for which class, what is left out, what comes first, what the pupils' devices show. The app says
  what is not ready yet (a picture is missing, a question does not fit on a phone). Saved. In class: one tap on "Start".

## 6. Teaching

A lesson is a story played with a teacher. The four kinds of story are built as you described them. One thing was wrong and is repaired first:
**today every learner sees the lesson-only stories** in the list, on the map and in the choice. After the change they see them only in teacher mode.

**Three devices.**

- The **big screen** shows the slide, the map or the vote. Nothing to click there.
- The **pupils' devices** do not need to show the same. Normally they say "Look to the front". A question appears by itself. Who wants to can take the
  big screen onto their own device and enlarge it and move it there, only for themselves. Where there is no big screen, the teacher sets
  "The same as the big screen" once.
- The **teacher's phone is the desk**:

```
┌──────────────────────────────┐
│ ‹  The gift of the Magi   ⋮  │
│ ┌────────────┐┌────────────┐ │   two small live pictures;
│ │ big screen ││ pupils     │ │   a tap makes one large,
│ │  (live)    ││ (live) 23  │ │   a tap makes it small again
│ └────────────┘└────────────┘ │
│ To say                       │   my notes for this step
│ Ask first why the watch …    │
│ They may answer …  ▾         │
│──────────────────────────────│
│ ✓ The letter                 │   all steps: done, left out,
│ ● Vote: what would you give? │   now, still to come;
│ ○ The comb                   │   a tap jumps there,
│ – The shop      (left out)   │   the small sign leaves one out
│──────────────────────────────│
│ [ Back ]  [ Map ]  [ Next → ]│   always at the thumb
└──────────────────────────────┘
```

  No minutes and no "step 7 of 12". Leaving the lesson halfway keeps the place; next time the first button is "Go on at: Vote …".

**Notes only for the teacher** are a key of the format on a step of the story: what to say, which answers to expect, typical misconceptions and how to meet
them, background, sources.

*Honestly about the protection:* the notes are never sent to the big screen or to a pupil's device in the lesson, never printed for pupils, never put
on a public page, and the app shows them only in teacher mode or to an author. But they lie in the same knowledge base that the pupils read. Somebody
with technical skill who searches the data on their own device could find them. A real lock would need a second key and a second place for each story,
and that would change the rights of access. So: nothing about a pupil and no secret belongs into these notes. For teaching notes it is enough.

**On their own, together.** One button lets the class go through a story or a laboratory alone. The desk shows a list: who is where, who is done, what is
missing. **"Back to the front"** brings everybody to the big screen. "On your own again" brings everybody back to where they were, also next week.

**Preparation.** The teacher goes through the whole story alone, without a class: each step with both sides (what the class sees, what only the teacher sees), each
question can be tried, notes can be read and written, and everything can be printed.

## 7. What became of the old

| Old | Now |
| --- | --- |
| Class sessions ("Zajęcia") | not in the menu; under "Older" where a base has some; they still open and play |
| Lesson planner ("Zaplanuj lekcję") | replaced by *Prepare a lesson*; saved old plans stand under "Older" on the Lessons page and still run |
| Units over several lessons | not in the menu; still reachable in the class that has some |
| Old hexagon map | in the menu only for a base of facts; in a world under "Older" |
| Placement test ("check what you know") | no longer offered; the arena does this. Old flows with such a step still play it |
| Overview ("Przegląd") | *Import → Look through* for the author, *Prepare* for the teacher |
| "Accept all" in the import | gone, see 3 |
| Sessions and Competitions | one entry *Live* with two tabs |
| Rewards as an own tab | in *My progress*; the rules in *Set up* |

Nothing is converted and nothing is deleted. No answer, no tower, no place in a story, no old lesson is touched.

## 8. What it does not do

- A story made of sound pieces without a flow (a plain audio play) cannot be led step by step. The teacher can play it on the big screen or give it to the class
  to hear alone.
- What the teacher moves inside a picture on the phone does not move on the big screen.
- Somebody who joined with a code and has no access to the base can follow and answer, but cannot go on alone; they keep "Look to the front".

---

# For the builders

Paths are relative to `frontend/src/app/cogita/` unless they start with `/` or another folder is named. Rules of the house: every text through `t()`/`useT()` in en, de, pl;
motion only M1–M9, W1–W9; tokens, no inline style; controls ≥ 44 px, text ≥ 12 px, 390×844 first, no long press. No new library, **no migration, no change of the
service**.

## A. The map of all parts today

*W* = may write, *R* = only reads, *T* = may lead a class. "World" = the base has a world map (`baseWorldViewOf(lib) !== null`, `classes/subWorld.ts`), "facts" = it has none.
The address never changes; the column "New place" says which menu entry is lit.

### A1. `#/workspace/knowledge/<base>/…`

| Address today | Who | New place |
| --- | --- | --- |
| *(nothing)*, `wpisy`, `wpisy/<id>` | W, R | Write → **Entries**. For R: More → "Look up" |
| `dodaj`, `dodaj/<form>`, `dodaj/nowy/<kind>` | W | Entries (a button "Add" at the top of the page) |
| `schematy/rodzaje`, `/dodawanie`, `/wyswietlanie` (+ `/<id>`) | W | **Set up** → Kinds, Forms, Views |
| `ustawienia` | W | **Set up** → Settings |
| `json` | W | **Import**, first tab |
| `do-zrobienia` | W | **Import**, tab "To do" |
| `propozycje` | W | **Suggestions** |
| `zaproponuj` | R | More → "Suggest something" |
| `wejscia`, `wejscia/<id>` | W | **Set up** → Ways in from the Library |
| `stare` | W, when old entries exist | More → **Older** |
| `schemat…`, `wpisy/dodaj…`, `wpisy/nowy…` | old links | as today through `cogitaTrail` |

### A2. `#/workspace/learn/<base>/…`

| Address today | Who | New place |
| --- | --- | --- |
| *(nothing)* | all | World base: **World**. Facts: **Reviews** |
| `swiat`, `swiat/<view>`, `swiat/…/wieza/<id>`, `?z=` | all | **World** |
| `odcinki`, `odcinki/<id>`, `/powtorka`, `/edytuj` | all when any | **Stories** |
| `arkusze`, `arkusze/<id>`, `/druk`, `/druk/klucz`, `/edytuj`, `nowy` | all when any (W always) | **Laboratories** |
| `nauka` | all | **Reviews** |
| `nauka/<revision>` | all | Reviews; runs that revision as today |
| `powtorki`, `powtorki/<id>` | W | **Set up** → Review plans |
| `postepy/ja` | all | **My progress** |
| `postepy` | R | My progress (shows `ja`) |
| `postepy`, `postepy/<area>`, `…/osoba/<holder>` | W, T | **Classes** |
| `nagrody`, `nagrody/odznaki` | when rewards are on | **My progress** → Rewards |
| `nagrody` for W (the rules) | W | **Set up** → Rewards; new tail `nagrody/zasady` shows only the rules |
| `klasy`, `klasy/<class>`, `…/swiat` | T | **Classes** |
| `klasy/<class>/plan…`, `klasy/<class>/jednostki` | T | Classes; reached through **Older** |
| `sesje`, `sesje/<id>`, `/ekran`, `sesje/klasa/<class>` | T | **Live** → Sessions |
| `sesje`, `sesje/<id>` | R | More → "From your class", only while something is open for them (B5) |
| `zawody`, `zawody/<id>`, `/ekran` | T (R as above) | **Live** → Competitions |
| *new* `lekcje`, `lekcje/<episode>` | T | **Lessons** |
| `przebiegi`, `przebiegi/<id>`, `/graj` | facts: all · world: W | facts: **Flows**. World: **Set up** → Paths and flows. `/graj` works for all |
| `sciezka` | facts: all | facts: **Order of learning**. World: no entry, the address still opens |
| `mapa` | facts: all · world: when a landscape view exists | facts: **Map**. World: More → **Older** |
| `karty`, `karty/<id>` | W | **Set up** → Card templates: facts always; world only when the base has template documents |
| `grafiki`, `grafiki/<id>` | W | **Set up** → Graphics |
| `przeglad` | W | **Import**, tab "Look through" |
| `zajecia`, `zajecia/<id>`, `/sam`, `/edytuj` | all when any | More → **Older** |
| `ustawienia` | W | **Set up** (the same page as in Knowledge) |

### A3. Addresses outside a base (not changed here)

`learn`, `knowledge` (the lists of bases: Part 4, `COGITA-WORLDS.md`), `learn/bez-sieci…`, `#/workspace/klasa/<class>/<base>`, `#/zawody?…`, `#/seat/…`, the start page of the small
shell (`classes/LearnerHome.tsx`, `/frontend/src/app/shell/LearnerShell.tsx`).

## B. The menu

### B1. One file: `menu.ts` (new, pure)

```ts
export type MenuSide = 'learn' | 'write';                       // the two parts of today: 'learn' | 'knowledge'
export type MenuWho = 'learner' | 'teacher' | 'author';
export type MenuPlaceId = 'world' | 'stories' | 'labs' | 'reviews' | 'progress' | 'order' | 'flows' | 'oldMap' | 'lessons' | 'classes' | 'live'
  | 'entries' | 'import' | 'suggestions' | 'setup' | 'lookUp' | 'suggest' | 'fromClass' | 'older';

export interface MenuFacts {
  readonly writes: boolean; readonly leads: boolean; readonly teaching: boolean;   // teaching: teacher mode is on (and leads)
  readonly world: boolean; readonly ofWork: boolean; readonly rewards: boolean;
  readonly stories: number; readonly labs: number; readonly flows: number; readonly classSessions: number;
  readonly landscapes: number; readonly templates: number; readonly oldEntries: number; readonly openForMe: number;
}
export interface MenuEntry {
  readonly id: MenuPlaceId; readonly who: MenuWho; readonly slug: string;         // the word in the address
  readonly covers: readonly string[];                                             // other words that light this entry
  readonly place: 'bar' | 'more' | 'older';
  readonly phone?: true;                                                          // one of the three on the phone
  readonly when?: (f: MenuFacts) => boolean;
  readonly tabs?: readonly { readonly slug: string; readonly key: string; readonly when?: (f: MenuFacts) => boolean }[];
}
export const MENU: readonly MenuEntry[];                                           // THE list; its order is the order on the screen
export const SET_UP: readonly { readonly slug: string; readonly key: string; readonly says: string; readonly when?: (f: MenuFacts) => boolean }[];
export function menuOf(side: MenuSide, f: MenuFacts): { bar: MenuEntry[]; more: MenuEntry[]; older: MenuEntry[]; first: string };
export function entryOf(trail: readonly string[], f: MenuFacts): MenuEntry | null; // which entry is lit; null: page without entry
```

- `parts.ts` stays the address layer: `partOfTab`, `cogitaTrail`, `cogitaPath`, `SCHEMA_PARTS`. `KNOWLEDGE_TABS`, `KNOWLEDGE_MORE`, `LEARN_TABS`, `LEARN_MORE` and the two `…_READER_TABS`
  move into `MENU` and are deleted. `lekcje` joins the set `LEARN`.
- Order of `MENU`: World · Stories · Laboratories · Reviews · My progress · *(facts:* Order of learning · Flows · Map*)* · Lessons · Classes · Live ‖ Entries · Import · Suggestions · Set up.
  In a base of facts Reviews comes first.
- `phone`: learner World, Stories, Reviews (facts: Reviews, Flows, My progress); with teacher mode World, Lessons, Classes; author Entries, Import, Set up. When the lit entry is under "More", the
  button "More" carries its name (as today).
- `isWorkBase`: the side "Write" has no link to learning in the bar (as today); it stands under "More".
- The words: new file `cogitaMenu.json` (en, de, pl): `menu.<id>`, `setup.<slug>`, `setup.<slug>Says`, `more`, `older`, `teacherMode`, `toWrite`, `toLearn`.

### B2. How it looks

- `CogitaHome.tsx` keeps `nav.cg-subtabs.cg-parttabs`, `MenuButton` and `Marker`; it only reads `menuOf`. The link to the other side is today's `cg-other-part`, named "Write" and "Learn".
- Second row only when the lit entry has `tabs`: the same `cg-subtabs` markup (component `PlaceTabs` in `CogitaHome.tsx`). Import: Import · To do · Look through. Live: Sessions · Competitions. My progress: What I know ·
  Rewards. Classes: Classes · Progress.
- Phone (`useWidth` on the bar, below 640): three entries + "More". `MenuButton` shows: the rest of the bar, a line, "Teacher mode" (`checked`), the "more" entries, a line, "Older" entries under their heading.
- "Teacher mode" calls `setTeachChoice` (`lesson/MapClassTools.tsx`). `leads` comes from `useLeadAreas`; ask it only when teacher mode is on, or when "More" opens (it costs two requests). Until it is known the item is not shown.
  Teacher mode without the right (role taken away): `teaching = choice === 'lead' && areas.length > 0`.

### B3. Set up: `SetUpPage.tsx` (new)

`ustawienia` without a tail shows the list `SET_UP` (one line each: name, one sentence, ›) and below it the settings of today (`CogitaSettings`). The pages behind keep their address; at their top stands "‹ Set up". No new
frame, no dialog.

### B4. Old addresses: nothing is thrown away

`entryOf` must find an entry for every row of A1 and A2, except the two marked "no entry". A page without an entry opens with no entry lit. The first page is decided in one place, `menuOf().first`; `CogitaHome` line
"`const tab = …`" uses it. Attention: today an unknown or hidden word falls back to the first tab. After the change every *known* word opens its page, also when its entry is hidden (`zajecia` in a base without class sessions
shows its empty page). Only an unknown word falls back. A reader who opens a page of the author gets the first page, as today.

### B5. Something runs in the class: nothing new to build

A learner has no entry "Live", and needs none. What runs comes to them by itself already: `ClassSessionWatch` (`classes/ClassSessions.tsx`, mounted in `/frontend/src/app/App.tsx`) shows every session, contest and game of
their classes over every page, and `FollowGate` the led lesson. What is left are tasks and homework to do alone: they stand on the start page (`LearnerHome.tsx`), on the class page and as pennants on the map, and under More → "From your
class" (`sesje`), only while something is open (`openForMe`; asked when "More" opens).

### B6. Check: `/frontend/scripts/app-cogita-menu-check.mjs` (new)

1. The tables A1 and A2 as data: address, facts → side, lit entry, page. 2. Every word of `KNOWLEDGE` and `LEARN` is covered by exactly one entry or stands in the list "no entry". 3. A learner never gets a teacher or author entry; an
author without a class no teacher entry; a world base none of `order`, `flows`, `oldMap` in the bar. 4. Never more than three entries with `phone` for one person. 5. Every key exists in en, de, pl. 6. "Older" is empty in a base that has nothing old.
`app-cogita-check.mjs`, `app-learn-here-check.mjs` and `app-tower-address-check.mjs` name `parts.ts` and must stay green.

## C. Import on one page

### C1. What exists and stays

The engine is good and stays: `json.ts` `planImport`/`importProblems`/`applyImport`, `importReview.ts` (changes, `Decisions`, `importSession`), `ImportReviewPanel.tsx` (field beside field, editing), `KitReviewSection.tsx`, media and ZIP of
`CogitaJson.tsx`, "works follow" (one transaction). What is wrong is the order, the missing weight, and the default.

### C2. The page: `importPage/ImportPage.tsx` (new; `CogitaJson.tsx` shrinks to it)

| Step | Shows | Made from |
| --- | --- | --- |
| 1 Choose | drop zone, file button, paste; ZIP, VTT; "Description of the format" and the AI prompt folded | today's `load`, format tree of `ui/JsonPanel.tsx` |
| 2 What it does | four groups with numbers | `importGroups(changes, decisions)` |
| 3 Checks | blocked → must → should → notes of the file → info; "was there before" folded | `importFindings` |
| 4 Take over | one button with the numbers; what it waits for | `readyToTake` |
| 5 Still to connect | list with a button each | `toConnect` |
| – Take a file out | export, package, one flow, feedback | today's left half; `JsonPanel` gets one optional prop `only?: 'export'` |

Steps 2–4 appear only when a file is there. Step 5 also stands at the top of "To do", because it is still true tomorrow. After a new file, the page scrolls to step 2 (a plain scroll, no motion of its own).

### C3. The pure part: `importPage/importSteps.ts` (new)

```ts
export type ChangeWeight = 'plain' | 'look';
export function weightOf(c: ImportChange): { weight: ChangeWeight; why: LookReason | null };
export type LookReason = 'deleted' | 'listShorter' | 'rightAnswer' | 'needs' | 'whole' | 'kept';
export interface ImportGroups { added: ImportChange[]; plain: ImportChange[]; look: Map<LookReason, ImportChange[]>; untouched: number }
export function importGroups(changes: readonly ImportChange[], total: number): ImportGroups;
export function readyToTake(g: ImportGroups, d: Decisions): { ready: boolean; open: number; counts: { added: number; changed: number; deleted: number } };
```

- `look` when: `remove` · a list whose `before` has members missing in `after` (`listShorter`, with their names) · the fields that hold the right answer of a question (`rightAnswer`) · what comes before (`needs`, prerequisite fields: `prerequisites.ts`) ·
  a whole document replaced: a view, the settings, a flow that loses steps (`whole`) · a deletion that texts point to (`kept`, off as today).
- `Decisions` gets `open: ReadonlySet<string>`: ids of `look` that nobody decided. `defaultDecisions`: new on; **plain on** (today: off); `look` neither on nor off, in `open`; `kept` off and not in `open`. A choice for the group exists only inside the opened group.
- `fills` and `resolves` stay plain. "Accept all" and "Reject all" of `ImportReviewPanel.tsx` are removed; at *plain* stands "Leave all of these out" (safe direction only). 2026-12-27 (owner): one "Accept all" is back above the choices; it takes what is still open and says how many of them delete something; nothing is accepted before it is pressed.
- More than 30 in a group: the first 5 stand open, the rest folded with the number (as `<details>` today).
- The rule sentences (C, owner's part 3) stand at `untouched`, at `deleted` and at `listShorter`.

### C4. The checks see the world as it will be: `importPage/plannedBase.ts` (new)

`plannedBase(lib, session, decisions): Promise<CogitaLibrary>` copies the entries of the base into a `MemoryStore` (`memoryBase.ts`; the same way as `/frontend/src/app/importCheck/knowledge.ts`) and applies the accepted changes there. Then `worldChecks` (`worldChecks.ts`) for the present and for the
planned base; compare by `code + entity/tower/path + step`:

- `worse` = only after, `better` = only before, `same`. Shown in the order must, should, info; first `worse`, then "This file repairs N", then `same` folded.
- `must` in `worse` does not block (the owner decides), but the button says "Take over although N serious things are open". Only `importProblems().blocked` blocks.
- It costs seconds in a large base: after the first paint, never on the way of the button; again 600 ms after a decision changed; a run that is no longer needed stops. While it runs: "Checking the world…" (`ui/Loading.tsx`). Compute the present only once per file.
- **Must not write or send:** `MemoryStore` seals and sends nothing. Test: the library's store must have the same revision and the network no request.

The warnings of the file (`plan.warnings`, today ~20 checkers in one list without weight): beside `warnings: string[]` (stays, `ImportCheck.js` uses it) `planImport` returns `warningMarks: readonly { at: number; source: WarnSource }[]`: before each checker is called one line notes from which index on the texts are its own (`{ at: warnings.length, source: 'flow' }`). `importPage/warnWeight.ts` maps the source to
must, should or info. Nothing in the checkers changes.

### C5. Still to connect: `importPage/toConnect.ts` (new, pure)

One list from what exists: media needs (`layers/layersImport.ts`; `MediaFiles` of `CogitaJson.tsx`), `@@…` links that lead nowhere (`useBrokenWorldLinks`, `WorldLinks.tsx`), references to the Library without a source, texts in the Scriptorium that follow (`worksFollowing`), feedback the file answers
(`feedbackImport.ts`). Each line: what, how many, one button to the place. Nothing open: one line "Everything is connected".

### C6. Checks

`/frontend/scripts/app-import-page-check.mjs` (new): weights and groups for a file with each case (new, corrected text, shorter list, `null`, changed right answer, changed prerequisite, `kept`); the button is not ready while `open` is not empty; default decisions write exactly what the button counts; the comparison for a file that
creates one `must` and repairs one; nothing written by `plannedBase`. `app-import-check.mjs`, `app-import-registry-check.mjs`, `app-json-check.mjs`, `app-world-checks-check.mjs` stay green; `ImportCheck.js` is generated again by its script if `json.ts` changed.

## D. How the learner goes through a world

### D1. One function, one card

- **`worldmap/model/nextStepInput.ts`** (new, pure): `nextStepInputOf({ mdl, chapters, stories, labs, labStages, path, tasks, fadingDay, goal, at }): NextStepIn`. It takes over the code of `regions/MapView.tsx` (`const next = useMemo…`, ~line 679). `nextStep.ts` itself does not change.
- **`learnNext/nextOfBase.ts`** (new): the same step without the map. `towerStatesOf` (`learnHere/towerStates.ts`) gives world and state; `mapDataOf` (`worldmap/regions/useMapData.ts`, pure) gives layers and hints; `chaptersOf`/`chapterHomes` (`model/chapters.ts`). `towerStatesOf` returns today no `ModelWorld`: add `model` to what it returns.
  Kept per base revision and progress version, computed after the first paint. If the regions cannot be built without the map in reasonable time (measure with the large fixture), then without `chapters`: rules 1, 2, 3, and for rule 4 `nextTowerIn` (`learnHere/`). Say so in the as-built note.
- **`learnNext/nextWords.ts`** (new, pure): `NextStep` → `{ say, button, href }`. **`learnNext/NextStepCard.tsx`** (new): one sentence, one button, and "Choose something else" (→ World; in a base of facts → Stories or Flows). With `choose`: two or three buttons.
- **Into the map with a task:** `swiat?go=<what>:<id>` where what is `review` (a short round of this region) or `path` (this section). `WorldScreen.tsx` opens at once when `go` is there (as with `?z=`), `WorldLandscape.tsx` does it once (the actions exist: the round of the `fading` step, `travel(section)`) and takes `go` out of the
  address (`history.replaceState`). A tower keeps its lasting address `…/wieza/<id>`; story `odcinki/<id>`, laboratory `arkusze/<id>`. The website of yesterday ignores `go` and shows the map.

### D2. The goal

`goal = { kind: 'region' | 'tower' | 'story', id }`, chosen on the start card, in the region's box ("This is my goal") and on a story. Kept as a position of the learner, `flow: 'goal:<libraryId>'`, `step: '<kind>:<id>'`, with the existing sealed position event (like `episode:<id>`), so it follows the learner to every device
and needs no new storage. Into the next step: a region, or the region of a tower, is `current`; a story comes first in `begun.stories`, also when it is not begun. No new rule. (Builder: check that no list of running stories shows `goal:`; `runningStory.ts`, `progressJson.ts`.)

### D3. From the first opening to the hundredth: each gap and its smallest change

| Moment | Today | Smallest change |
| --- | --- | --- |
| Opens the base for the first time | tab "Learn" with a list of review plans | World is first; the `StartCard` says the base's own sentence (description in the settings) and "Start" |
| Comes back | the card says only "Start the map" | card = `NextStepCard` + second button "Open the map". `StartCard` (`worldmap/WorldStart.tsx`) gets an optional `next`. The map still never opens by itself |
| Chooses | the tour, then `choose` on the map | the choice becomes the goal (D2); changeable on the card |
| Loses in the arena | extra question, path offered | nothing (Part 2) |
| Leaves a path in the middle | `path: null`: the next step never names it | give the last path with `pathPaused` true; its position's time decides which one is the last |
| Ends a path | `StoryNextChoices.tsx`: next flows | first the arena of its tower ("Now show it"), then the next step |
| Ends a story in the world | back to the map, which has the step | nothing |
| Ends a story from the list or a page | sheet "finished", only "to the list" | `NextStepCard` in the sheet (`episode/EpisodePlayer.tsx`, `finished`) |
| Ends a laboratory | own build, solution, workshop; no way on | `NextStepCard` at the end of `worksheet/run/LabAfter.tsx` |
| Wants to review | list of the author's plans | Reviews page (D4) |
| Asks "what do I know?" | numbers per card, other limits than the map | *What I know* (D5) |
| On the start page or class page | due counts, "Learn" | one `NextStepCard` per base (`classes/LearnerHome.tsx`, `classes/ClassPage.tsx`) |
| Sees a story for teachers | it stands in every list | D6 |

### D4. Reviews: `reviews/ReviewsPage.tsx` (new; address `nauka`)

World base: the regions with towers that are due (`fadingIn`, `model/advice.ts`; limits from `knowness.ts` only), deepest first: name, "N towers", button → `swiat?go=review:<region>`. One button above all: the round `nextStep` would offer. Nothing due: "Nothing is due. Next: …" with the `NextStepCard`. Below, only when there
are any: "Prepared for you", the review plans with due cards (today's list of `LearnTab`). Base of facts: today's `LearnTab` as it is.

### D5. My progress

`Progress.tsx`, own part, section *overview*, world base: first one line per region with three numbers and one bar: firm, due, not known, from `towerStatesOf` (the same as the map), tap → that region on the map. Below it today's sections. Second tab *Rewards* = `RewardsTab` without the rules. No own limits anywhere in this file: only
`knowness.ts`.

### D6. Which story is for whom: `story/storyMode.ts` (new, pure)

```ts
export type StoryUse = 'self' | 'lesson' | 'both';
export function storyUse(lib, episode: Pick<Episode, 'id' | 'flow'>): StoryUse;   // flow "use": 'self' → self, 'lesson' → lesson; none or 'episode', or no flow → both
export const storyFits = (use: StoryUse, teaching: boolean): boolean => use === 'both' || (use === 'lesson') === teaching;
export function storiesFor(lib, teaching: boolean): Episode[];
```

Used at **every** place that lists stories: `episode/EpisodeTab.tsx` (list), `worldmap/regions/useMapData.ts` (`episodes` in `layerDataOf`: the people on the map), `worldmap/WorldLandscape.tsx` (~1411, ~1550), `choose/chooseModel.ts` (~223), `worksheet/LayerLinks.tsx`, `classes/LearnerHome.tsx`, the house's box, the next step. In teacher
mode the story has the small sign "with a teacher" when its use is `lesson`. The two versions of kind 3 therefore never stand side by side and **need no key that binds them**. An address to a lesson-only story opened by a learner: one sentence "This story is told together with a teacher" and the `NextStepCard`; no error.
An author without teacher mode sees them too, with the sign, on the Stories page only (otherwise the author could not find what they wrote).

### D7. Checks

`/frontend/scripts/app-next-everywhere-check.mjs` (new): the same learner gives the same step through the map's input and through `nextOfBase`; paused path before laboratory; goal region, tower, story; words and address for every kind in three languages; `go` is read once. `/frontend/scripts/app-story-mode-check.mjs` (new): four kinds × teacher mode on/off ×
every list function; no lesson-only story in the learner's layers. Existing: `app-wm-chapters-check`, `app-wm-layers-check`, `app-learn-here-check`, `app-learn-choice-check`, `app-map-start-check`, `app-story-episode-check`.

## E. Prepared

**Learner.** Ready when: the goal is set (D2); the questions are counted and the progress is loaded (`learnerStatus`); on wish the world is kept on the device (`WorldOnDevice.tsx`, exists). All three stand on the start card: goal (change), next step, "Keep on this device". Nothing else to build.

**Teacher.** `lesson/prepare/ready.ts` (new, pure): `lessonReady(lib, episode, cards, media, prep, klass): ReadyLine[]` with `{ code, weight: 'must' | 'should', step?, href? }`:

| Code | Says |
| --- | --- |
| `noFlow` | this story has no steps; play it, or give it to the class alone |
| `media` | a picture or sound of a step is missing |
| `question` | a question cannot be answered on a phone, or its entry is missing |
| `long` | a slide does not fit on the big screen (`lesson/LessonFit.tsx`, `slideLint.ts`) |
| `needs` | towers this story needs that most of the class has not won (from the class progress; no names) |
| `class` | the class has nobody in it, or no base |
| `noNotes` | info: steps without notes |

What is hidden from a class: exists (the class's own world, `klasy/<class>/swiat`); the page links there. What is shown first: exists (class task towers, "Zadaj"); the page links there and offers "Set the towers of this story as the class's task".

**One tap.** "Start" stands on the Lessons page, on the class's card (`classes/TeacherConsole.tsx`) and on the class page for the teacher. It uses the newest preparation for this class; when a lesson was left halfway it says "Go on at: …".

## F. Teaching

### F1. One lesson = one session, and one stream

Today there are two worlds: the *lesson session* (`lesson/LessonHost.tsx`: steps, votes, second round, jump) and the *follow session* of a class (`follow/`: map, phone of the pupil opens by itself, modes). They have the same kind in the service (`lesson`) and both seal a `config`. Decision: **the lesson of a class is its running follow
session, whose `config` also carries `parts`.** `readLessonConfig` ignores unknown keys and `isFollowConfig` only asks for `follow === true`, so the website of yesterday can read it in both ways.

```ts
interface LessonConfig {                       // lesson/lessonTally.ts, all new keys optional
  …; follow?: true; classArea?: string; library?: string;
  pupils?: 'front' | 'same';                   // F4; absent = 'same' (old lessons stay as they were)
  skipped?: readonly string[];                 // '<flow>:<step>' left out by the teacher
}
type LessonFlowPart = { flow; start?; episode?: string };   // episode: whose bound questions may be asked
```

- `lesson/startClassLesson.ts` (new): `startClassLesson(lib, me, klass, prep)`. Uses `startFollow` (one running follow session per class) and sends the `config` with `parts`. A follow session already runs → a new `config` event in it (the last one counts, as in `savePlan`). It has no code and no link, like every
  follow session; so `ClassSessionWatch` does not open it a second time beside `FollowGate`.
- A lesson without a class (link, QR code) stays today's lesson session; the desk works there too, only without the map and without "on their own".
- **Repair on the way:** `contentOfLibrary(lib, cards)` in `LessonHost.tsx` is called without `{ owner: episode }`, so a question bound to a story (`scope: narrative`) cannot be asked in a lesson of that story. Give it `part.episode`.
- **Repair on the way:** `reportStep` in `follow/followHost.ts` drops `scene` (speaker, picture). Send it, as `sendStep` does.

### F2. Which messages carry it (all exist or are free words)

The service allows the host any kind of 2–16 characters `a–z 0–9 _ -` and participants `join, answer, leave, hello, react, ready, attempt, progress, help, prompt` (`/backend/Api/Cogita/Cogita.Session.cs`). It never sees inside: all bodies are sealed under the session key or, from pupils, for the class intake.

| What | Message | State |
| --- | --- | --- |
| what the lesson consists of | `config` (host) | exists, new optional keys |
| step on the big screen | `step` (host) | exists |
| vote opens, closes, result | `question` + plain `slot`, `poll`, `reveal` | exist |
| map on the big screen | `follow-map`, `follow-show` | exist |
| who leads | `follow-lead` | exists; the desk claims it with its first action, a second tab says "led elsewhere" |
| together, path, explore, free | `follow-mode` + `run` | exists; `run` gets optional `episode`, `lab`, `resume: true` |
| what pupils' devices show | `follow-pupils` `{ show: 'front' \| 'same' }` | **new word**, 13 characters |
| pupil's answer | `answer` | exists |
| where a pupil is | `progress` | exists (used by units); own shape, F5 |
| halfway | state `paused` | exists |

**No migration, no change of the service.** Limits that matter: 64 KB sealed per event, 50 events per call, 50 000 per session, a closed session takes nothing, closed ones are dropped after 60 days. A lesson left halfway is therefore `paused`, not closed.
Old website + new stream: unknown words are ignored; pupils see the big screen on their device (as today). New website + old stream: absent keys = today's behaviour.

### F3. The desk: `lesson/desk/` (new)

- `lesson/useLessonEngine.tsx`: taken out of `LessonHost.tsx` without a change of behaviour. Returns `{ player, now, opened, votes, decide, jumpTo, back, skip, pause, take, round }`. `player` is the hidden `FlowPlayer learner={null}` that walks the story. `LessonHost` (computer, large layout) uses it as before; `LessonDesk` uses it with the player `hidden` and `inert`, muted.
- `desk/deskModel.ts` (pure): `deskSteps(sp: StoryPath, stream: readonly StreamStep[], skipped, notes)` → `{ key, name, kind: 'slide' | 'vote' | 'question' | 'choice' | 'lab' | 'map', state: 'done' | 'now' | 'left' | 'next', branch? }[]`; `nextOf`, `backOf` (the step before in the *stream*, so Back after a jump is right). From `storyPath.ts`; branches of a choice stand indented and only the chosen one stays open.
- `desk/LessonDesk.tsx`: the picture in the owner's part 6. `desk/DeskPictures.tsx`: the two live pictures are the real components, `LessonScreen` / `FollowScreen projector` and `LessonPlay`, fed from the same `opened`, drawn at 1280×720 and 390×844 and scaled with CSS; not interactive; a tap makes one large (`ui/FullFrame.tsx`). Under 360 px or when it stutters: only one,
  changed with `ui/Segment.tsx`. `desk/DeskNotes.tsx`, `desk/DeskSteps.tsx`, `desk/desk.css`.
- Buttons: Back · Map · Next, with a vote: Close the vote · Show the result · Next. In ⋮: On their own (F5), pupils' devices (F4), big screen (link, QR), who is here, stop here, end the lesson.
- **Leave out**: `skipped` in the config; `useLessonEngine` walks past such a step through the exit `next` (or `skipExitOf`, `modes.ts`). A left-out vote whose exits differ: the way of "right". Reversible with one tap.
- **Stop here** = state `paused`. **Go on** = running, `jumpTo` the last `step` of the stream. Closing the browser is the same as stopping: the place is in the stream.
- Where: `SessionHost` in `Sessions.tsx` shows `LessonDesk` when the session has `parts` and the width is < 900 px, or `?desk`; otherwise `LessonHost` with a link "Desk". On the world map the teacher's `FollowBar` gets "Desk".

### F4. Pupils: `follow/FollowScreen.tsx`

- `pupils: 'front'`: `follow/PupilFront.tsx` (new): "Look to the front", the title of the lesson, a button "Show it here". Tapping shows what `same` shows; "‹ Look to the front" goes back. The choice belongs to this device and this lesson (state, not stored). A question always comes by itself and goes back when it is closed.
- Start with a class on a projector (the big-screen link was opened, seen by `present`): `front` is offered, otherwise `same`. The teacher's choice in ⋮ → "Pupils' devices".
- **Enlarge and move:** `lesson/ZoomView.tsx` (new, small): two fingers or + and −, drag when enlarged, double tap back; CSS transform on the slide; buttons ≥ 44 px, so it works without gestures. The map and the scenes have their own moving already: there the pupil is let free (`cam` of the teacher ignored) until "‹ Look to the front".
- **Repair on the way:** `FollowLive` gives `LessonPlay` `learner={null}`: right answers to tower questions of a lesson led on the map are lost for the pupil. Give the pupil's learner (as `SessionPlay` in `Sessions.tsx`). Class questions (no `about`) and predictions never count, as today.

### F5. On their own, together

- Teacher: ⋮ → "On their own" → this story (from here, or from its start), or a laboratory linked to it. Sends `follow-mode { mode: 'path', run: { flow, step, episode?, lab?, resume: true, at } }` with `setFollowMode` (`followHost.ts`).
- Pupil: `episode` → `EpisodePlayer`, `lab` → `WorksheetRun`, with their own learner and their own place. `resume: true`: go on at your own place when you have one, else at `step`. The big screen shows the title and how many are done, no names.
- `EpisodePlayer` and `WorksheetRun` get one optional prop `onWhere?(w: { step: string; done: number; total: number; state: 'here' | 'done' })`. `follow/pupilWhere.ts` (new) sends it as `progress { participant, what: 'story' | 'lab', id, step, done, total, state, at }`, sealed for the intake: at a change of step, at most every 5 s, and once at the end; with it `left`, what is still open (steps or tasks, at most 40; shown on the desk when the pupil's step is tapped). **No answers**: only the place.
- Desk: `desk/DeskWho.tsx` (new): one line per pupil: name (from `join`, only the teacher can open it), step name, done / here / not begun / away (> 60 s silent), sorted: not begun, furthest back, done. A tap on a step name shows this step. Folded: "18 done · 5 on the way · 2 not begun".
- **Back to the front** = `setFollowMode('mirror')`: everybody sees F4 again; the players close as with ×, their places are kept (`episode:<id>`, flow position, `worksheet:<id>`). "On your own again" sends the same `run` with a new `at`. At home the pupil finds the story as the next step (`resume`).

### F6. Notes for the teacher: the key `"teacher"`

Inside the `config` of a step of a flow, and with the same shape at the top of the flow (beside `name`) for the whole lesson:

```json
{ "id": "vote-gift", "type": "question", "x": 0, "y": 200, "config": {
  "of": "@gift/q/what-would-you-give", "predict": true,
  "teacher": {
    "say": "Ask first, explain later. Give them a minute with their neighbour.",
    "expect": ["Most choose the watch chain.", "Some say: nothing, they are poor."],
    "misconceptions": [
      { "when": "The gifts were useless.", "meet": "Ask what each of the two now knows about the other." }
    ],
    "background": "O. Henry wrote the story in **1905** …",
    "sources": ["@gift/source/story"]
  } } }
```

- Everything is optional. `"teacher": "text"` is the short form of `{ "say": "text" }`. `expect` may be one text or a list; `misconceptions`: a list of `{ when, meet }`; `sources`: entries or texts. `say`, `expect`, `meet` and `background` are Markdown as on slides.
- `lesson/teacherNotes.ts` (new, pure): `readTeacherNotes(v): TeacherNotes | null`, `teacherNotesProblems(v): string[]` (unknown key, wrong shape), `notesOfFlow(flow): Map<step, TeacherNotes>`, `withoutNotes(config)`.
- The import keeps every key of `config` already (`graph.ts` `readGraph`). New: `modes.ts` `modeProblems` reports the problems (it is called by the import already).
- **Two mistakes that must be said loudly:** `"teacher"` *beside* `config` is dropped by `readGraph` without a word; and `"teacher"` on a **slide or question entry** would be shown to everybody. Both are seen only in the raw file: one line in `json.ts` calls `misplacedNotes(doc)` (`teacherNotes.ts`); package 2 owns that file and adds it.
- The key at the top of the flow: check with a round trip that `flow.ts` and the export keep it.
- Names inside `sources` are mapped like other names in `config` (`json.ts` `graphOut` walks all of it); the round trip in the check proves it.

**Never leaves the teacher's side.** The places that must not carry it, each with a line in the check:

| Way out | Why it is safe, or what to do |
| --- | --- |
| `step` event, `LessonStep`, `StepScene` | they name their fields one by one; `teacher` is not among them. Keep it so |
| `LessonScreen`, `LessonPlay`, `FollowScreen`, `FlowPlayer` for a learner | read nothing from `config.teacher`; the desk reads it itself, not through the player |
| the desk's two live pictures | are drawn from the stream, not from the flow |
| `publish.ts` (public pages), offline copy for guests | publishes entries; if a graph is ever written out: `withoutNotes` |
| search (`search.ts`), notes, `AwayLearn` | do not index `teacher` for somebody who does not write |
| print for pupils | only the print of the preparation shows them, headed "For the teacher" |
| exports | the author's export contains them (otherwise a round trip would lose them); learner exports hold no flows |
| AI access of an area (MCP `get_knowledge_setup`) | contains them, like all of the author's set-up; say it in the guide |

**The protection, honestly:** hidden in the app for everybody who neither writes nor is in teacher mode; **not** sealed apart. Who reads the base has its key, so the data lies readable on their device for somebody who takes the app apart. Sealed apart would need a second area with other readers per base: a change of the rights of access, which this order forbids. If the
owner wants it later: the same reader function, notes in a document of the class area; the format does not change. The editor and the guide say: "Nothing personal, no secret."

### F7. Preparation: `lesson/prepare/` (new)

- `LessonsPage.tsx` (address `lekcje`): 1. running or halfway ("Go on at: …"), 2. prepared (class, story, "Start"), 3. stories for teaching = `storiesFor(lib, true)` with needs, introduces and "Prepare". At the end, only when there are any: "Older: lesson plans" (`isPlanSession` with a plan of points → `klasy/<class>/plan`).
- `lekcje/<episode>` → `PreparePage.tsx`: choices at the top (class, pupils' devices, the readiness list E), then all steps from top to bottom, each with **both sides**: left what the class sees (the item view of `explore/Explore.tsx`, taken out as `explore/ItemView.tsx`: slide, or question with "Try it"), right the notes (readable; editable for who writes, `StepNotesEditor.tsx`), and "Leave out".
  On the phone one below the other. The steps come from `storyPath`, votes and branches marked.
- **Saved** as today's plan: `savePlan` (`lessonApi.ts`), a paused session of kind `lesson` without a code: config = the lesson's config of F1. So it is sealed for the class area, seen on every device of the teacher, and a second teacher of the class finds it.
- **Start** = `startClassLesson(lib, me, klass, prep)`, then the desk. One tap.
- **Print:** the same page with a print style: both sides, "For the teacher" at the top; and "Only what the class sees".
- **"Prowadź tutaj"** of the map (`MapClassTools.tsx`) stays for towers without a story; at a story's person or house in teacher mode the button is "Teach this story" → `lekcje/<episode>`.

### F8. Checks

`app-teacher-notes-check.mjs` (new): a story whose every note contains one marker word is led completely; the marker stands in no event, no published module, no learner's list; short form, wrong shape, on an entry → message; export and import again → the same. `app-lesson-desk-check.mjs` (new): order of steps with branches; leave out, jump, back, halfway and on; bound question
asked in its story; config read by `readLessonConfig` and `isFollowConfig` of today. `app-own-together-check.mjs` (new): path mode with story and laboratory, `resume`, places kept after "Back to the front", the list on the desk, no answer inside `progress`. `app-lesson-prepare-check.mjs` (new): readiness lines, saved and read again, old plans still listed. Stay green: `app-lesson-check`,
`app-lesson-plan-check`, `app-lesson-together-check`, `app-follow-check`, `app-session-host-check`, `app-session-draft-check`, `app-unit-check`, `app-class-session-check`, `app-class-check`, `app-explore-check`, `app-contest-check`.
**In the browser** (LocalDB through `dbn.sh`): three windows (projector 1280×720, pupil 390×844, desk 390×844), one lesson with a vote, a jump, halfway and on, on their own and back.

## G. What leaves the menu

| Thing | Files (stay) | Shown under "Older" when | Entry points to remove |
| --- | --- | --- | --- |
| Class sessions | `classSession/` | `lib.docs('classsession').length > 0` | tab `zajecia`; on the map they stay visible as lessons only in teacher mode |
| Lesson planner | `lesson/LessonPlanner.tsx`, `lessonPlan.ts`, `planRun.ts` | the class has a saved plan of points | button "Plan" in `TeacherConsole.tsx`, "from here plan" in `MapClassTools.tsx` |
| Units | `unit/` | the base has units (as today) | button in `TeacherConsole.tsx` moves into the class's "Older" |
| Old hexagon map | `ExploreMap.tsx`, `landscape*.ts` | world base that has a landscape view | tab `mapa` in a world |
| Placement test | `worldmap/wmPlacement.ts`, `PlacementStep.tsx` | never as an entry | "check the region" in the region's box (Part 2.4 puts the arena there); the setting only when a flow has such a step |

Nothing of this code is deleted now: running sessions, saved plans and old flows still read it. "New" buttons go; opening, playing, editing and deleting stay.

## H. Work packages

Six builders. Each edits only their files. Shared files have one owner; a wish goes to the owner as a message, not as an edit. **MapView, WorldLandscape, WorldScreen, EpisodePlayer, LabAfter and `json.ts` are also touched by Part 2, and `LessonHost.tsx`, `lessonTally.ts`, `Sessions.tsx`, `importReview.ts` and `Explore.tsx` by "None of these" (2.9):** a package begins in such a file only when the agents for guardians, laboratories and stories have finished.

**Step 0: the shared words (first, small, all pure).** Package 1 writes `menu.ts` (types and list), package 3 `story/storyMode.ts`, package 4 `lesson/teacherNotes.ts` and the new optional keys in `lessonTally.ts`, package 5 the new words in `follow/followModel.ts`. Then everybody can start.

### Package 1: Menu (most valuable together with 3a)

*Files:* `menu.ts`, `SetUpPage.tsx` (new); `parts.ts`, `CogitaHome.tsx`, `KnowledgeParts.tsx`, `LearnView.tsx`, `CogitaSettings.tsx` (head only), `RewardsEditor.tsx` (`zasady`), `cogita.css` (bar only); `cogitaMenu.json` ×3, `cogitaViews.json` ×3 (tabs); `app-cogita-menu-check.mjs`; `/documentation/COGITA.md` §14.1.
*Done when:* the menu check is green for all rows of A1 and A2; a reader, a teacher and an author each see exactly the table in "2. The menu" at 390 and 1280 px; every address of A1/A2 opened by hand in a test base shows its page.

### Package 2: Import

*Files:* `importPage/` (new); `CogitaJson.tsx`, `ImportReviewPanel.tsx`, `importReview.ts`, `KitReviewSection.tsx`, `Pending.tsx`, `WorldChecksPanel.tsx`, `json.ts` (only `warningMarks` and the one line for F6), `/frontend/src/app/ui/JsonPanel.tsx` (only `only`); `cogitaImport.json` ×3; `app-import-page-check.mjs`; `/documentation/JSON.md`.
*Done when:* C6 is green; the example files of `/templates/cogita` go through the page into a LocalDB base; a file with a deletion, a shorter list and a changed right answer cannot be taken over before three decisions; the network shows no write before the button.

### Package 3: The learner's way

*3a first (small, repairs something wrong today):* `story/storyMode.ts` and all its places (D6). This includes the two lists in `worldmap/WorldLandscape.tsx`, before package 5 begins there; afterwards that file belongs to package 5.
*Files:* `story/storyMode.ts`, `learnNext/`, `reviews/`, `worldmap/model/nextStepInput.ts` (new); `episode/EpisodeTab.tsx`, `episode/EpisodePlayer.tsx` (sheet "finished" only), `learnHere/towerStates.ts`, `worldmap/WorldScreen.tsx`, `worldmap/WorldStart.tsx`, `worldmap/regions/MapView.tsx` (next step, goal), `worldmap/regions/useMapData.ts`, `choose/chooseModel.ts`,
`worksheet/LayerLinks.tsx`, `worksheet/run/LabAfter.tsx`, `StoryNextChoices.tsx`, `Progress.tsx`, `classes/LearnerHome.tsx`, `classes/ClassPage.tsx`; `cogitaNext.json` ×3; `app-next-everywhere-check.mjs`, `app-story-mode-check.mjs`.
*Done when:* D7 is green; a made-up learner is led by the card alone from the first opening to the end of a small region (choose → arena → lost → path left → card → path → arena won → laboratory → story → review), with never a page without a next step; a learner finds no lesson-only story anywhere.

### Package 4: Desk and notes

*Files:* `lesson/useLessonEngine.tsx`, `lesson/desk/`, `lesson/teacherNotes.ts`, `lesson/startClassLesson.ts` (new); `lesson/LessonHost.tsx`, `lessonTally.ts`, `lessonStep.ts`, `Sessions.tsx`, `ModeEditor.tsx`, `modes.ts`; `cogitaDesk.json` ×3; `app-lesson-desk-check.mjs`, `app-teacher-notes-check.mjs`; the word "planned" in the guide's 1.7 and the format of `opowiesci-AI.md` (together with whoever owns the guides).
*Done when:* the two checks are green, the lesson checks too; the computer layout of `LessonHost` is unchanged; a whole lesson is led on 390×844 with one thumb; the marker word is found nowhere outside.

### Package 5: Pupils, on their own, together

*Files:* `follow/PupilFront.tsx`, `follow/pupilWhere.ts`, `lesson/ZoomView.tsx` (new); `follow/followModel.ts`, `followHost.ts`, `FollowScreen.tsx`, `FollowBar.tsx`, `LivePanel.tsx`, `follow.css`; `worldmap/WorldLandscape.tsx` (`go`, path mode, "Teach this story"); `onWhere` in `worksheet/WorksheetRun.tsx` and, by message to package 3, in `EpisodePlayer.tsx`;
`lesson/desk/DeskWho.tsx`; `cogitaFollow.json` ×3; `app-own-together-check.mjs`, `app-follow-check.mjs`.
*Done when:* F4 and F5 work in three windows; a pupil who was at step 5, was called to the front and sent back, is at step 5, also after a reload; a right answer to a tower question in a lesson counts for the pupil; the old build of the website next to the new one shows the big screen and lets pupils answer.

### Package 6: Lessons page and preparation (after 4)

*Files:* `lesson/prepare/`, `explore/ItemView.tsx` (new); `explore/Explore.tsx` (takes `ItemView` out, else unchanged), `lesson/lessonApi.ts`, `lesson/MapClassTools.tsx`, `lesson/LessonPlanner.tsx` (heading "Older"), `classes/TeacherConsole.tsx`; `cogitaLessons.json` ×3; `app-lesson-prepare-check.mjs`.
*Done when:* prepared at home on one device, started in class on another with one tap; both sides of every step visible, every question can be tried without counting; the print of both kinds looks right; old plans and units open and play.

### Order and value

| Order | What | Why |
| --- | --- | --- |
| 1 | Step 0, then **3a** | small; today learners see the teacher's stories |
| 2 | **1** and **2** at the same time | no file in common; the owner feels both every day |
| 3 | **3** (rest) and **4** | after Part 2 has left the map files |
| 4 | **5** and **6** | build on 4 |
| 5 | one fresh reviewer | goes through every address of A, the three windows of F8, and searches for the marker word |

If the time does not suffice, what can wait without leaving a hole: "Look through" as a tab (the address works), the goal on a story, *What I know* per region, `ZoomView`, the print, `DeskWho` sorted. What must not be half done: package 1 (all or nothing), the default decisions of the import together with `look`, and F4 without F5's "Back to the front".

## I. Decisions, and where to change them

| Decision | Why | Change it in |
| --- | --- | --- |
| Address words stay; only names and places change | 60 places build addresses; links in texts and messages live for years | `menu.ts`, `cogitaMenu.json` |
| Two sides, Learn and Write, not one bar with 12 entries | fits on a screen; each person sees their own | `menu.ts` `who`, `CogitaHome.tsx` |
| Reviews keeps the address `nauka`; `powtorki` is the author's plans | due messages and old links point to `nauka` | `menu.ts` |
| Plain changes are on, changes to look at wait for a choice | today everything is off, which leads to the blind "accept all" | `importReview.ts` `defaultDecisions`, `importSteps.ts` `weightOf` |
| New serious findings warn, they do not block | an unfinished world must be importable | `ImportPage.tsx` step 4 |
| The goal is a position of the learner | no new storage, on every device | `learnNext/` |
| A class's lesson is its follow session with `parts` | one stream, no service change, pupils' devices open by themselves | `startClassLesson.ts` |
| Pupils see "Look to the front" when a big screen is there | the order: the screens need not show the same | `config.pupils`, desk ⋮ |
| Key `"teacher"`, hidden but not sealed apart | the rights of access must not change | `teacherNotes.ts` |
| No key that binds the two versions of a story | nobody ever sees both at once | `storyMode.ts` |
| Old code stays | sessions and plans that exist still read it | G |

## State of the work

| Package | State |
| --- | --- |
| 1 Menu | **built** (2026-12-26), see "As built: the menu" |
| 2 Import | **built** (2026-12-26), see "As built: the import" |
| 3a Lesson-only stories hidden · 3 The learner's way | **built** · **built** (2026-12-26), see "As built: the learner's way" |
| 4 Desk and notes | **built** (2026-12-26), see "As built: the desk" |
| 5 Pupils, on their own, together | **built** (2026-12-26), see "As built: pupils and on their own, together" |
| 6 Lessons page and preparation | **built** (2026-12-26), see "As built: lessons and preparation" |

### As built: the desk (package 4, 2026-12-26)

Described in `COGITA.md`, "The teacher's desk". Where it differs from the design above, and why:

| Design | Built | Why |
| --- | --- | --- |
| `deskSteps(sp: StoryPath, …)` | `deskModel.ts` reads the counted graph itself (`countedGraph`, mode lesson) | `storyPath.ts` draws the learner's way: it joins steps to parts and drops predictions, the most common vote of a class |
| Close the vote · Show the result | one button | the result is what one closes a vote for; two taps with 30 pupils waiting are one too many |
| `modes.ts` `modeProblems` reports the notes | `misplacedNotes(doc)` in `teacherNotes.ts` says all of it | `modeProblems` never sees the flows of stories |
| `desk/DeskWho.tsx`, "On their own" | package 5 | they need the pupils' side; `desk/LessonDesk.tsx` has the place (`who`) and the menu |
| pupils' devices "front / same" in ⋮ | built, hidden until `PUPILS_FRONT_BUILT` (`follow/followModel.ts`) is `true` | package 5 draws "Look to the front" |
| the map in the small picture of the big screen | a sign; the map itself when the picture is large | a second map in WebGL is too much for a phone |
| – | a vote carries the `order` of its options (`lesson/letters.ts`) | a device with the code alone saw letters in another order than the big screen |
| – | `startClassLesson` begins with a `step` without a name (`again: true`) | the same follow session is used again: what was shown earlier must not count as done |

For the next packages: **5**: `PUPILS_FRONT_BUILT`, `FOLLOW_PUPILS`, `followNow().pupils`, `FollowRun` `episode` / `lab` / `resume`. **6**: `startClassLesson`, `classLessons` ("Go on at: …"), `useDeskRows` and `deskStepName`
(the steps with their notes), `DeskNotes` to read, `NotesForm` to write. A **prepared** lesson carries no `follow` in its config; by that the two are told apart (`isPlanSession`, `loadPlans`).

### As built: pupils and on their own, together (package 5, 2026-12-26)

Described in `COGITA.md`, "The pupils' devices in a lesson" and "On their own, together". Where it differs from the design above, and why:

| Design | Built | Why |
| --- | --- | --- |
| the big screen is seen by `present` | it says so itself: `big-screen` (plain: a number of the window, on or off), at once, every minute, when it closes | `present` cannot tell it from the teacher's own device |
| the teacher chooses `front` at the start | said by nobody: `front` as long as a big screen is open, otherwise `same`; a word of the teacher (⋮ → Pupils' devices) holds | nothing to think of when the lesson begins; lessons led on the map keep what they had |
| `setFollowMode` | the desk sends `follow-mode` itself (`desk/DeskOwn.tsx` `useOwn`), without a new action of the lesson | `followHost` belongs to the map; the desk also runs on a device that does not lead there |
| a story or a laboratory | also a path and the questions of a tower (`arena`) | the order asks for all four |
| `flow`, `step` only for a story | never empty, also for a laboratory (`worksheet:<id>`) and a tower (`arena:<tower>`), and `focus` holds a map | the website of before asks for both and then shows the story, or the map, instead of nothing |
| "On your own again" sends the same `run` | "Go on with …" stands first in the choice | one place for it |
| `FollowLive` hands the learner to `LessonPlay` | `follow/keptVotes.ts` counts, once, when the answer is shown | it also keeps the answer while there is no network, over a reload, and when the lesson ended while the phone was away |
| the enlarged slide is dragged | it scrolls (one finger, arrow keys, mouse drag) | a gesture of its own would take away the page's |

For the next packages: `onWhere` (`follow/pupilWhere.ts` `OnWhere`) is what any player may say of the pupil's place; `ownRunNow(opened)` says whether the class is on its own.

### As built: lessons and preparation (package 6, 2026-12-26)

Described in `COGITA.md`, "Lessons and their preparation". Where it differs from the design above, and why:

| Design | Built | Why |
| --- | --- | --- |
| `explore/ItemView.tsx` taken out of "Look through", for a list with both sides of every step | `Rehearsal.tsx`: the desk itself over a stream that lives only in the tab (`useRehearsal.ts`) | the teacher sees the real big screen and the real pupil's device, and tries a question the way a pupil will; nothing is drawn twice. The whole lesson at a glance is the printed sheet |
| `lessonReady(lib, episode, …)` | `ready.ts` weighs facts, `prepFacts.ts` gathers them | the rules can be read and checked without a base |
| `needs`: towers most of the class has not won | names what the stories build on, with a link to the progress of the class | the progress of a class is opened answer by answer (its intake); too slow for a page one opens in passing |
| "Set the towers of this story as the class's task" | a link to the class's world, where tasks are set | the tool stands there |
| Start on the class page for the teacher | a link to Lessons there; the one tap is on the Lessons page and on the class's card | the class page opens the base without the teacher's keys |
| the old planner hidden | `klasy/<class>/plan` under the heading "Older", new plans still possible there | a way through towers can be planned nowhere else |
| – | a lesson that runs in the class is stopped (after a question), not ended, when another one starts | it stays under "Go on at: …" |

A teacher who may only **read** the base but leads a class can prepare and start lessons and sessions: the service asks for the right to write only in the area of the class
(`Cogita.Session.cs`). No right was changed; `SessionsTab` now shows them the form, for their classes only.

### As built: the menu (package 1, 2026-12-26)

Described in `COGITA.md` §14.1. Where it differs from the design above, and why:

| Design | Built | Why |
| --- | --- | --- |
| `phone?: true` on an entry | a table `PHONE` (learner, facts, teacher, author) in `menu.ts` | the three differ by person; a missing one (no stories) is filled by the next |
| "World" = `baseWorldViewOf(lib) !== null` | that view must also be drawn as a world (`landscape.style`) | the function falls back to any view, so a base of facts would have been a world |
| the drawing in `CogitaHome.tsx` | `CogitaMenu.tsx` | the page file only says which word opens which page |
| three entries + "More" on the phone | the same, and at every width what does not fit goes under "More" | long words, large text, tablets: nothing scrolls sideways |
| ask `useLeadAreas` only with teacher mode or when "More" opens | for whoever may write at once | their "More" may hold nothing but the switch, and would not be there to open |
| Stories when there are any | also for an author of a world without stories | the first one is made there |
| Stories, Flows: counted in the base | for whoever reads: those of their mode (`storiesFor`, `flowsFor` in `story/storyMode.ts`); the list of flows shows a lesson's flow in teacher mode, with its sign | no entry opens an empty page |

For the next packages: **Lessons** (6): `BUILT.lessons` → `true` in `menu.ts`, one line `tab === 'lekcje'` in `CogitaHome.tsx`. **Reviews** (3): replace `LearnTab` at
`tab === 'nauka'`. **Import** (2): replace `CogitaJson` at `tab === 'json'`; its tabs (To do, Look through) come from the menu. The check M7 and M8 follow by themselves,
but the line "not built yet" of M7 goes when the lessons stand.

### As built: the import (package 2, 2026-12-26)

Described in `COGITA.md` "The import review" and `JSON.md`; the files stand in `ARCHITECTURE.md` (`cogita/importPage/`). Where it differs from the design above, and why:

| Design | Built | Why |
| --- | --- | --- |
| `weightOf(c)` reads the change | `importReview.ts` puts the facts on each change (`changeFacts.ts`), `weightOf` only weighs them | the facts need the base (kinds, options, steps), the rule stays pure |
| `look` = deletion, shorter list, right answer, prerequisite, whole | also: a field a file empties with `null` counts as deleted; the reworded right option counts as "another right answer" | the owner sees what is gone; the app cannot know whether new words mean the same |
| | another accepted answer (only more), a view or settings that only gain something: plain | nothing is lost |
| one choice per change | fields of one question that hold only together (options and which is right) are one choice | half of it would mark a wrong answer as right |
| `kept` off and not in `open` | the same; "Delete" is offered there | |
| differences field by field | only the parts that differ, in words; steps by their title | the owner reads no code |
| | the kinds every base has are compared as they are read, in any language | the same file imported again said "1 changed" for ever |
| again 600 ms after a decision | 600 ms, longer where a run takes longer; where it takes more than 1.5 s only when no choice is open any more, and the page says so | a run holds the browser as long as it lasts: nobody should be stopped between two choices |
| `worse/better/same` by code, place, step | the weight belongs to it; several at one place are matched one for one | "3 of 4" that becomes "2 of 4" is not a new finding |
| findings of `worldChecks` | also those between worlds (`worlds/outerFound.ts`) | they stand only in the app |
| step 5: `toConnect.ts` drawn by the page | `ConnectList.tsx` (a file `ToConnect.tsx` beside `toConnect.ts` is the same name on Windows); the box "links into other worlds" of To do is part of it | one list instead of two |
| tests with the service | the base in memory, the same `planImport`/`applyImport` | the service itself does not change |

Set up → Kinds uses the same list and the same rule for the button (`useImportReview`).

**How long it takes** (made-up world, a machine fully busy with other work, headless Edge at 390 px; without a browser: `TOWERS=2000 NO_BROWSER=1 node scripts/app-import-page-check.mjs`):

| | 2 104 entries (400 towers) | 10 504 entries (2 000 towers, a file of 3.3 MB) |
| --- | --- | --- |
| "Reading the file…" stands there after | 0.3 s | 0.1 s |
| step 2 stands there after | 1.4 s | 3.6 s |
| the checks are done after (before and after the import, both) | 7.7 s | 10 to 13 s |
| the longest single time the page does not answer | 2.5 s | 3.4 s (reading), 1.9 to 3.8 s (each check) |
| a choice is drawn after | 0.36 s (before the change named beside) | 0.09 s (0.65 s before `removalEffects` in `json.ts` passed over entries that point at nothing deleted) |

Added by the review of the same day: a list under a word no import reads ("entites") is named under "serious" and nothing of it is written (`unknownLists` in `json.ts`); a file with nothing to
import says why; with a file of the whole world "stay as they are" no longer says that a file only adds. An unknown *field* inside an entry is stored without a word, as before.

Before this package the reading of 10 504 entries took 6.1 s (`flowIssues` in `json.ts` looked for every step in the whole list; now a map). The checks run in the page itself, not in a worker: while
they run (after the first drawing, and once more after the last decision), a tap waits that long in a base of this size.

### As built: the learner's way (packages 3a and 3, 2026-12-26)

Described in `COGITA.md` §14.1a; the files stand in `ARCHITECTURE.md` (`cogita/learnNext/`, `cogita/reviews/`). Where it differs from the design above, and why:

| Design | Built | Why |
| --- | --- | --- |
| the base's own sentence = "description in the settings" | a new setting `description` (one sentence, at most 300 characters; Set up, import and export); without one the card says how many regions and towers there are | there was no such setting |
| "Start", then the tour, then `choose` on the map | the two or three regions stand on the card itself; a tap makes one the goal | one step less, and the map still never opens by itself |
| the fallback without regions, if they are too slow | not needed | made-up world of 600 towers and 6 000 questions, busy machine: 1.4 to 3.4 s the first time (after the first paint, in pauses; the map finds it ready), 0.1 to 0.6 s for another learner, 0.01 to 0.2 s again |
| `nextStep.ts` does not change | it changed after the review of the same day: a story or a laboratory that is closed is never the step; instead the tower that opens it, when it stands in this region (`opens`), then the region's next open step, then that tower wherever it stands; when nothing in this world opens it, its region with the name of what waits (`waits`). A story on a flow counts as begun after its first step, one waiting only for its ending does not come back, and of several begun stories the one left last comes first | the card said "Listen" for a story the map keeps closed |
| the input of the rule | `nextStepInput.ts` offers no round while nothing warns but what was answered **today** | a tower won right after wrong answers may warn from the first minute, and the next step was "a short round" with the question just answered |
| `?go=` taken out once it is done | taken out **before** the map opens (`takeGo`), done as soon as the map can be used | the open map lays its steps over that entry of the history: × came back to it, and the map opened again |
| the card at the end of `LabAfter.tsx` | also under "finished" on the list of a laboratory without a page "result", and when it is opened again as a free workshop (`LabNext`) | most laboratories have no such page |
| – | a link at the end of a story or a laboratory opened by its own address leads where it says (`ui/FullFrame.tsx`); a task inside a laboratory keeps the place open (`leaveTo.ts` `stepInside`); a link from a place on the map to another thing of the world opens the map there (`WorldScreen.tsx`, once the old map's steps are out of the history: `chat/backStep.ts` `afterStepsBack`) | before, every one of them ended on the map, where the thing lies, or before the entrance |
| Reviews: only the plans with something due | the others under a fold; the daily goal and the spacing line stay | nothing of yesterday is lost |
| "not known" in the progress lines is red | pale | what was never learned is pale on the map, too |
| the goal on a story | the button stands on the stories not finished yet, and in a region's box; "at" (the region one stands in on the map) wins over the goal | the map keeps showing what is near |
| "Choose something else" → World; facts: Stories or Flows | the first of stories, flows, reviews that is not empty for this person (`factsElse`); not shown when the button leads to the same page | a base whose stories are only for lessons led to an empty list |
| cards outside a base (start page, class) | they say the step and lead there, they write nothing (a choice is made inside) | the learner's place in a base is written only in the base |

**The way was walked** by a made-up learner with the card alone (`frontend/scripts/app-next-way-check.mjs`, page `harness/nextWay.tsx`): first opening → region → arena, lost → path left in the
middle → card → path → arena, won → next tower → region conquered → story → two towers → laboratory → nothing left → five hours later the round → progress; pictures `night/way-*.png`.
