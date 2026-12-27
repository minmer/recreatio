# One world, one workbench: the complete order (final version, one shot)

Repository: `minmer/recreatio`. Written against commit `af4dd6d` (2026-12-22). This file is **complete and replaces every earlier version** (also the one called "final", if you have seen it). It answers your design note (`WORKBENCH.md`) and adds the world around the laboratory. The numbers of sections 1 to 8 and 10 to 12 are those you know; parts A to D stand in front, sections 4.5, 8.1, 9 and 13 are new or rewritten. If the code has moved on, the code wins; tell me what changed.

---

## A. The very first thing: the tutorial of the map

Do this before anything else; it is small and must not be forgotten.

Today the map tour starts by itself once per world and device (`tourAuto` in `cogita/worldmap/WorldLandscape.tsx`, the effect with `p.tour.auto` in `regions/MapView.tsx`, `regions/MapTour.tsx`, `regions/tourSeen.ts`).

- **It never opens by itself.** For nobody, in no world, also not the first time.
- It is always to be found **in the house** (the Start panel, `startTour` in `modes/learnerMode.tsx`), for everybody. The entry in the menu ☰ may stay.
- **Only a new person gets a hint:** at the first opening an **arrow** points to the house: "Here is the guide to the map." New is whoever comes with a new link, or without any link, and has left nothing in this world yet.
- **Whoever has ever done something in this world sees no arrow**: any answer, run, position, value or point of his, in the account, under his link or on the device. The arrow disappears with the first touch of the house or as soon as he begins something, and does not come back.
- When a class is led or followed, no arrow.
- The tutorial itself will be built anew later. **Do not work on its content now.**
- Prove it with a check: new person → arrow, no tour; person with one stored answer → neither; the house opens the tour in both cases.
- For the legend that opens by itself: leave it, but mention it in your report.

---

## B. One shot: build all of it, lose nothing

I want this in **one go**. Do not stop after a phase, do not wait for a yes, do not hand over a part and suggest the rest for later. My experience: we discuss something, then come improvements, half gets lost, and I am convinced it is built because we talked about it. This must not happen here.

**So there is a ledger.** Section 13 lists every requirement with a number. Before you write code, save this file as `documentation/cogita-workspaces/WORKBENCH-ORDER.md` and copy the list into `documentation/cogita-workspaces/WORKBENCH-STATUS.md`. It is the memory of this work, not your context:

| Column | Content |
| --- | --- |
| number, requirement | as in this file; nothing is deleted, merged or reworded to something easier |
| state | `open` · `partly` · `done` |
| where | files |
| proof | the check with its number, or the picture, that shows it. **Without a proof it is not `done`.** "Exists already" needs a proof too |
| note | what is missing, what you decided |

- Update it after every package, before you begin the next. When your context is shortened or you continue in a new session: **read the order and the ledger first**, then go on at the first open row.
- A check `app-bench-ledger-check` reads the ledger: every number from this file is there, every `done` names a proof that exists.
- **No placeholders:** no button without function, no "coming soon", no function that only returns a fixed value, no test that is switched off or made softer. If something does not work out, the row stays `partly` and says why.
- **Questions:** decide yourself in the spirit of the principles, write it into `DECISIONS.md` with one sentence why, and go on. Stop only where something cannot be undone or could destroy data of learners.
- After every package the app is whole: types, checks and i18n are green, old laboratories run. So it does not matter where one looks at it.
- At the end, go once through the whole ledger **against the running app**, not against your memory: open each thing, look at it, correct the state. Then the final report (section 13).

---

## C. One world: everything is full screen, and everything lies in the map

### C.1 What I want

The map is full screen. The laboratory is full screen. The questions are full screen. The stories are full screen. The lessons are full screen. **Conceive each of them as a full-screen application, not as a part of a larger page.** They can still be put into a page (C.4), but that is a possibility, not the form they are made for.

And they are **parts of something larger: one world.** I do not want the feeling of leaving the world of towers, entering a world of laboratories, leaving that too and going into a world of stories. The story *is* what happens in the map. The laboratory *is* a building in the landscape that one rebuilds. The questions *are* the tower. One goes closer, and one goes back. One is always in the same world.

The content for this exists. My concept `documentation/cogita-world-concept.md` (B2, B4, B8) already says it: towers are knowledge, paths teach, helpers walk through the world and tell, laboratories ask for application. (It calls them fortresses. That is no longer right, see C.8.) **This part is about the experience of it.** Do not change the concept, the measuring (B3) or the towers.

### C.2 What stands in the way today (read from the code)

- **Stories and lessons lead out of the map**: the panel of a walking person links to other pages (`routeLink` → `odcinki/<id>`, `zajecia/<id>`).
- **The laboratory stands on the map as a fortress, which is the wrong picture (C.8), and I found no way in.** Its panel in `MapView.tsx` lists what it needs and uses; there is no button. One reaches it over the tab *Arkusze*, "Wybór nauki" or a class session.
- **Explanation paths, reviews and runs replace the map** (`runNode` in `WorldLandscape.tsx`: "an Stelle der Karte"), in full screen as another tab.
- At loading a grey veil asks how the map should be opened (`WorldInvite.tsx`).
- **Full screen exists several times**, each with its own header and its own Back: `ui/FullFrame.tsx`, `Fullscreen` in `ui/Modal.tsx`, `choose/ChooseStage.tsx`, `useFullScreen` of the map, `PathMap` (`whole`), the full picture of a slide.
- Good and to be used: `holdFullPage`, `useBackStep`, `InFullFrame`, the walkers (`m3Walkers.ts`), the camera (`glide`), the playback of what changed (`worldPlay.ts`, `WorldFlight.tsx`), detours (`detour.ts`), positions that are kept (`positionFor`), `useMotion`.

### C.3 One stage, and places in it

There is **one stage** (one full screen, one header, one Back). In it are **places**. Every place lies in another place:

| Place | Lies in | One gets in by | Coming out, one sees |
| --- | --- | --- | --- |
| **Map** (island, region) | the world | opening the world | – |
| **Tower**: its questions, its battle | the region | touching the tower; the camera goes to it and it opens | the tower has grown, changed colour or stands as before |
| **Path**: slides and questions towards a tower | the road | walking the road | the road is open, one stands at its tower |
| **Story** (episode) | the person who walks on the map | touching her or following her | she has gone on to the next tower and waits there |
| **Lesson** | the teacher's figure and her route | the same as a story | the same |
| **Laboratory** | its building, a ruin at first | going closer to it, then the bench opens | the building has grown by a stage or more (C.8) |
| **Review** | the towers that fade | "Defence" | colour comes back, tower by tower |
| **Contest, class** | the same stage | at once, without flights; time counts there | the result |

A **question** is therefore not a card in a list but a full-screen place at the tower it belongs to: the question above, the answer below, the same task line and the same bottom as on the bench. Several questions follow each other in place, without returning to a list.

A **story** happens *in* the map. Its scenes open at the tower they speak about; between two scenes the camera travels with the person to the next tower. While one only listens, the map is the picture. Where a slide or a drawing is needed, it fills the screen and gives way again.

### C.4 A place can stand anywhere

Every place is one component with one contract, independent of who shows it:

```ts
interface WorldPlace {
  kind: 'map' | 'tower' | 'path' | 'story' | 'lesson' | 'lab' | 'question' | 'review' | 'contest';
  address: string;                       // lasting, can be shared
  name: string;
  inside: string | null;                 // the place it lies in
  render(host: PlaceHost): ReactNode;    // fills its container, whatever its size
}
interface PlaceHost {
  size: { width: number; height: number };   // of the container, never of the window
  enter(address: string, from?: Element | WorldPoint): void;   // go in, from the thing that was touched
  leave(result?: PlaceResult): void;         // go out; the surrounding place shows what changed
  detour(address: string): void;             // go somewhere and come back exactly here
}
```

- **In the world:** as described.
- **By its address:** the place opens at once in full screen; ‹ leads to where it lies *in the world* (from the laboratory to its building on the map), not to a list.
- **In a page or presentation:** the module shows the place live if it has room, otherwise a calm picture of its real state with one action, *Enter*. Entering makes it grow out of the page to full screen; leaving makes it shrink to where it was. The state is the same one.
- A place asks for the size of its container and never for `window`. Nothing is written for a "small version" beyond that.

### C.5 How it flows

1. **Going in is going closer.** The touched thing (tower, building, person, module) grows into the place. Going out is the same way back. Going on is travelling.
2. **The map stays where it is:** same position, same height, same direction. It stays mounted and rests while one is inside. If a weak phone must give up its drawing, keep the last picture as background and rebuild it before the learner is back.
3. **Never an empty screen in between**: no white, no spinner page, no "back to overview", no page "finished". The old picture stays until the new one is ready; what comes next is loaded while one still works.
4. **Short:** in and out up to about 400 ms, travelling between two towers up to about 1.2 s; every tap skips it. With reduced motion a soft change of picture, with motion off none (`useMotion`).
5. **Coming out shows consequences** where they happened, with the playback that exists. From there the next thing is offered, by the thing itself (the person waves, the next stones lie ready), not by a list.
6. **What belongs to the learner goes with him** and always stands in the same place: calculator, notebook, sound, how far he is.
7. **Detours:** in the laboratory I lack a concept. *Help* takes me to its tower; I look at two slides; ‹ brings me back to the bench, exactly as I left it, the tool still in my hand. The same from a story and from a question.
8. **Back** (‹, Esc, the button of the phone) always goes one step outwards *in the world*: panel → place → the place around it → map. Only from the map does it leave the world.
9. **One header for all**: ‹, the name of the place, below it small where it lies ("Laboratory · Current and voltage"). The bench puts its object header into the same row on a phone.

### C.6 The story that decides

I open the world. No question, no tutorial: the island, over the whole screen. By a tower a small person is standing and looks at me. I touch her. The camera goes down to her, she begins to speak, and the picture she speaks about opens over the screen. She asks something; the question stands where the picture was; I answer. The tower behind it gets a light. She walks on, I go with her, the road passes under us.

We come to a ruin. She stops: "Now you." I go closer, and the bench opens before me with a circuit on it. I build. I have forgotten what a capacitor does, tap *Help*, stand at the tower *Capacitor*, see two pictures, tap ‹, and my circuit is there as I left it. The LEDs blink. I step out, and while I look back the rubble is cleared away and a scaffold goes up. Some days later there will be walls, then a roof, and in the end light in the windows.

I never saw a list, a tab, a page, or a loading screen. I did not leave the world.

### C.7 What stays

- The tabs, lists, "Wybór nauki", links, page modules, class and contest keep working; they are other doors, and they lead **into the same stage**. The addresses of today stay valid.
- **The map itself is not redesigned**: its look, its controls, its panels stay. New is that its things can be entered, and how the laboratories look (C.8).
- Teachers who lead, followers and the projector (`followHost`, `Presenter`) see the same places; there the camera comes from the teacher as today.
- For the browser's own full screen (without its bars) the button stays, because browsers only allow it after a touch.

### C.8 What a laboratory looks like on the map: a ruin that is rebuilt in ten stages

**Laboratories are not fortresses.** Nothing is attacked, nothing is besieged; there are no seals, no defenders, no walls that fall. That was wrong, in my concept (B2, B8, B9) and on the map (`map3d/gl/models/fortress.ts`, there called a placeholder). Take it out.

A laboratory is the opposite: **something broken that the learner builds up again.**

**All laboratories look the same**, in every subject, small or large: the same ruin, the same way of building, the same house at the end. One recognises at once: this is a laboratory, and this is how far I am. **Nothing of its content is shown on the map**, no text, no circuit, no bench. The name says what it is about.

| Stage | One sees |
| --- | --- |
| 0 | the ruin: broken walls, stones and grass everywhere |
| 1 | cleared up: grass and rubble gone, the stones piled up |
| 2 | the foundation is whole again |
| 3 | a scaffold stands |
| 4 | the walls are half up |
| 5 | the walls are up |
| 6 | openings for windows and door |
| 7 | the beams of the roof |
| 8 | the roof is closed |
| 9 | the scaffold is gone, windows and door are in |
| 10 | finished: light in the windows, smoke, a flag, trees |

- **Which stage:** the share of the finished tasks by their `weight`, in tenths, rounded down. The first finished task leads to stage 1 at least; stage 10 comes only when everything is done. With few tasks one finished task brings several stages; then they are built one after the other before one's eyes.
- **What has been built stays built.** It never decays, also when knowledge fades. Fading belongs to the towers.
- **Going in:** a short, calm approach to the building, then the bench opens softly over the whole screen. The same for all. Whether the approach really looks good must be seen: put it behind **one setting**, so that it can be reduced to the soft change without a rebuild. Coming out one stands before the building again and sees what has been added.
- **What it needs:** from the towers it builds on a path leads to it. If a tower is still missing, that path is overgrown and the panel says what would help. Going in is always possible.

Rules for building it:

- One model with stages 0 to 10; the logic only gives it a number. So the look can be exchanged later without touching the logic.
- It must stay cheap: today all laboratories together take six draw calls; stay in that order. The flat map and the weak graphics get a simple symbol with three states: ruin, being built, finished.
- **Words:** replace fortress, seals and defenders everywhere a person can read them, in three languages (`cogitaRegions.json`, `worldChecks.json` `fortress.*`, `cogitaMap3d.json`, `cogitaDataFormat.json`, the guides). Rename in the code where it is safe. What is stored (`via: "fortress:…"`) must stay readable.
- What was counted stays counted: the rank *Meister* still asks that the laboratories of the region are finished. Only the picture and the words change.
- Write a dated amendment into `documentation/cogita-world-concept.md`; do not delete the old text there.
- With this order comes a sketch of the eleven pictures, `labor-ruine-10-etappen.svg`. It shows the idea, not the style: use the style of the map. Put it into `documentation/world-map/`.
- **I want to look at this and judge it.** Put a picture of all eleven stages, from near and from far, first in your report.

---

## D. Answers to your design note, and what is settled since

You have understood it. The cut, the state, the new keys and the way old kits and old worksheets are treated: **yes, build it like that.** On your points:

1. Options in the order of the kit, not by use: **yes.** One gets used to where something is. This holds for the whole bench: nothing changes its place by itself.
2. The check on the server stays static, trying the tools and `samples` happens in the browser and in the node checks: **yes.** The import dialog in the browser must then really do it and show the result to the author.
3. Numbers as tokens, `;` between arguments in German and Polish, `200 + 10 %` = 220 and written out: **yes.**
4. Matching groups by the best total overlap: **yes.**
5. Phone on its side with the task in one line: **yes.**
6. **A laboratory question outside a worksheet** (review, story, contest). Your proposal, a card that opens the frame, is still thought from a page. With part C it is simpler: *there is no outside.* The question **is** the bench, full screen, at once, in the same stage, with one task. No card with a button in between. In a review the bench comes where the next question would come; in a story it is the scene; in a contest it is there from the first second. Only inside a small page module stands the calm picture with *Enter* (C.4).
7. Two rounds for phase 1: not needed, because you do not stop (part B). Take the pictures for yourself and look at them.

8. **Settled since then:** a laboratory **is** a workbench with several tasks (9). Its questions can be linked and asked in every combination (9.3). Templates live in the Cogita world, once per world, and are only narrowed in a laboratory (4.5); so the bench kits of your note are **not** found through `SHIPPED_KITS` but in the world, where the import has put them. On the map every laboratory is the same ruin, rebuilt in ten stages (C.8). The tutorial only shows an arrow, and only to a new person (A).

The bench is the first place that is built after the contract in C.4. So the stage comes before the frame; section 12 has the order.

---

## 1. What this is about

A laboratory in Cogita should feel like a **workbench**. Something lies on it: a text, a circuit, a program. The learner works on that thing with tools from a toolbox. That is all there is on the screen.

Today a laboratory is a stack of modules. A task contains a small bench, and around it stand tabs, columns, cards, a sheet and buttons. The learner fills in what somebody else has arranged. We turn this around:

> **Today a task contains a bench. From now on one bench stands there, and the tasks are laid on it one after another.**

Think of a well-made presentation in which persons are coloured, passages connected and parts filtered. A teacher prepared all of that. In a laboratory **the learner prepares it**. He decides which groups exist, what they are called, what belongs to them and what is connected with what. The system does not lead his hand. It only checks **whether what he made makes sense**.

A laboratory teaches a **method**, not facts. The topic is material. Whoever has compared Luke 4 with Isaiah should afterwards be able to compare two other texts. Whoever has built the blinker should be able to build a pedestrian traffic light without instructions. So every laboratory ends with a task the learner solves alone, on an empty bench, as an application and not as a copy.

### Principles (they decide when anything below is unclear)

1. **Nothing is hard-coded.** A laboratory is made by a JSON import, out of templates that can be used again: toolbox, categories, what each tool does and offers, ways of marking, constraints, help, tasks (section 4). Code contains only general abilities. The single tool built into the app itself is the calculator (section 10).
2. **The bench knows no task and no subject.** No button may exist for one particular exercise. Test: if a control would make no sense in a different laboratory with the same kind of object, it is wrong. An earlier design of mine failed exactly here: it was built around one sentence of one task, and every other task became worse.
3. **The object is always in view.** The text, circuit or program never leaves the screen while one works.
4. **All tools are always available.** A task never takes tools away. (The toolbox of a large laboratory may grow, never shrink. An author may still limit the *parts* in the box, as today with `allow`/`offer`.)
5. **Nothing at the side. Not on the phone, not on the desktop.** No sidebar, no column of parts, no inspector on the right, no task list on the left. Below the object: one task line and one toolbox. Everything else opens over the bench for a moment and goes away again.
6. **The learner always sees where he is:** what is done, what comes now, what is still to come, and that help exists.
7. **Free to do, honest to judge.** Selecting is free. What is right, nearly right, wrong, optional, or not judgeable is written in constraints (section 7), never in the interface.
8. **The same starting picture for every subject.** Frame, places and ways of working never change. The shipped toolboxes differ only in their first category; what else differs is decided by the kit, not by the app.

---

## 2. The experience

These stories, the one about the world in C.6 and the one about the calculator in 10.1 are the specification. If a story works and feels calm, the work is good. If a rule below fights a story, the story wins; write it into `DECISIONS.md`.

### 2.1 A text, on a phone (390 × 844)

I open the laboratory. It fills the screen: no page around it, no tabs. I see **Luke 4,16–30**, only the text, well readable. At the bottom is one line: `● ○ ○ ○ ○  Who acts here? Make a group for every person.` and under it five tools: **Find · Group · Connect · Beside · Note**.

I read. The text scrolls under my finger as text does everywhere.

I tap **Group**. A low row opens above the toolbox. It is empty except for **+ New group**, because nobody prepared anything for me. I tap it, type "Jesus" and get a colour and a letter, J. The group is now *in my hand*: the Group button is lit, and at the lower edge of the text a chip says `J · Jesus ×`. I tap "he" in verse 16 and it is coloured. I draw my finger sideways over "stood up to read" and that is coloured. I move my finger up and down and the text scrolls. I take one word too many, touch the edge of the coloured piece and pull it back.

I notice that one "he" does not mean Jesus at all. I tap the coloured word, and where the tray was stand the options of a mark: **Give to someone else · Note · Split · Remove**. I tap the first, choose "Attendant", and the word changes its colour and letter.

I make "Listeners". The low row stays open, so changing between Jesus and Listeners is one tap. I choose **Only this one**: everything else goes pale, and I see at a glance what the listeners do from the beginning to the end of the scene. This is the moment the laboratory exists for. I prepared the view, and now it shows me something.

I tap **Check**. It says: "Listeners: 3 of 4 places found. Something is still missing near the end." It does not say which words. Verse 17, which I coloured too, is neither right nor wrong: "I cannot judge this one. Can you say why it belongs here?" I look, find verse 29 and check again. The first dot is filled and the line offers the next task. I did not have to look for a "next" button on another page.

Second task: *Which actions before and after the reading form pairs?* I am stuck. I tap **Help**. It does not tell me the answer. It moves the text to the place where I should look. If I tap again, it opens **Find** with a word already typed in: "book". I see both places, understand what is meant, and connect them.

Third task: *What does Luke take from Isaiah, and what is different?* I tap **Beside** and choose Isaiah 61 from the shelf. The screen divides: Luke above, Isaiah below, and I can pull the line between them. Each text scrolls on its own. I take **Connect**, tap a phrase in Luke, tap the phrase in Isaiah, and both get the number 1. When I later tap the 1 in Luke, Isaiah scrolls to its 1.

### 2.2 A circuit, on a desktop (1280 × 800)

The same picture. The circuit fills the screen, the task line and the toolbox lie under it, centred. The first tool is now **Parts** instead of Find. The other four are the same and stand in the same places.

The left half of the blinker stands, the right half is missing. I tap **Parts**, the tray opens upwards, I take a resistor, the tray closes and I see the circuit again. The resistor is in my hand, and the places where it can go light up. I tap one. The part is selected now, and where the tray was stand the options of a resistor: **Resistance · Turn · Note · Remove**. It is the same place and the same way as with the coloured word; only the kit says something else. I set 18 kΩ. I take the capacitor, then **Connect**, terminal to terminal. The LEDs begin to blink, and the line "blinks about once a second" ticks itself, because this can be measured. I did not press Check.

Then the task asks: *Which parts work together?* I use **Group**, the very same tool as in the text, and put R1, C1 and T2 into a group.

Last task: a pedestrian traffic light with a button and a waiting time. **The bench is empty.** Nothing leads me. The list of what it must do is there, every line ticks itself when it is true, and how I build it is my affair.

### 2.3 A program

The object is a program, line under line. The first tool is **Blocks**. I tap a line, open Blocks, and choose "wait … s"; it is inserted there. The task line says `1 of 3 works`. Opened, it shows the checks: "Cars see yellow before red ✓", "Pedestrians never have green while cars have green ✗", "Pedestrians have at least 5 seconds". They run after every change. I group lines ("cars", "pedestrians"). It is again the same tool as in the text.

### 2.4 The author

I want a new laboratory: two paragraphs of a constitution instead of Luke and Isaiah. I open no code and wait for no programmer. I (or an AI I ask) write a small JSON that says: take the method "compare two texts", take these two texts, these are the places that matter. I import it, and the laboratory stands there with toolbox, tasks, help and checks. In this one I would like to call *Group* "Rights and duties" and mark with a frame instead of a colour: two lines in the JSON.

Then I need a tool nobody has thought of: *mark a right and say to whom it is granted: citizens, everyone, the state*. I write down once what it works on, what is up for choice and what happens. From then on it is there for every marked place and in every laboratory that names it. I never say in which row it stands or how it looks on a phone; that is taken care of.

### 2.5 What must never happen

- I have to search for the task, or the task is gone while I work.
- Something opens and I no longer see what I am working on.
- I colour something and nothing happens, because without noticing I had another tool in my hand.
- I am told "wrong" because I took one word more than the author, or because I called the group "people" and not "listeners".
- A new laboratory, or a new tool, needs a programmer.
- An author has to think about rows, positions or screen sizes.
- I can finish the laboratory by tapping through it without having understood anything.

---

## 3. What exists today

Paths under `frontend/src/app/`. Much is good and stays. The kernels (`solver*`, `textRun`, goals, bench state) are the valuable part; **this work is mainly about the frame around them, about templates instead of fixed tools, about groups made by the learner and tolerant constraints, and about the calculator**.

| Where | What it does | What we do with it |
| --- | --- | --- |
| `pages/motion/scene/SceneBench.tsx`, `benchContext.ts`, `scene.css` (from line 226) | The bench. Layouts `wide` (parts left, object, inspector + goal + notebook right), `phone` (object above a sheet with snaps peek/half/full and tabs), `land` (column on the right). Gives the scene its places by portal: `left, inspect, steps, thumb, build` | **Replace the layouts.** Three columns, the half-height sheet and the side column all break principle 5. Keep the portal idea with new places |
| `pages/motion/scene/ThumbBar.tsx` | Undo, redo, Move/Connect, run/pause, fit | Dissolve into the object's header and the toolbox |
| `pages/motion/scene/SceneTools.tsx`, `SceneInspector.tsx`, `PartCard.tsx` | Box of parts with counts, inspector, "?" card | Becomes the tray of **Parts** and the `options` of the parts (4.2) |
| `pages/motion/scene/goal.ts`, `GoalList.tsx`, `task.ts` | `goal` as text or `[{when,label}]`; clauses range / compare / near with tolerance; live list ✓/✗/"measuring…"; graded by a fresh run | **Keep and extend** (section 7). Do not invent a second system |
| `pages/motion/scene/kits.ts`, `kitRefs.ts`, `kitCheck.ts`, `kits/*.json`; `"kits"` in the import (`cogita/json.ts`), doc kind `kit` | Kits as JSON documents: lasting names, `extend`, `basedOn`, words in three languages, own check, shipped kits like any other | **The base of section 4.** Extend it to toolbox, marks, checks and whole laboratories |
| `pages/motion/expr.ts` | The safe expression language of scenes, goals and generated questions, with its functions | Used by constraints and by the calculator |
| `pages/motion/text/` (`TextLab.tsx`, `textModel.ts`, `textRun.ts`, `TextStructure.tsx`) | Text as an object: words with stable numbers, coloured segments, numbered links, rule layers, structures, undo; goal functions `segments`, `links`, `count`, `all`, … Hand = one category or one link kind | Keep the kernel. **The categories are fixed by the author of the kit** (max. 12) and that is the main thing to change. No search, no filter, no zoom, no shelf |
| `cogita/InteractiveAnswer.tsx`, `cogita/sceneTask.ts`, `cogita/benchStore.tsx` | A question on the bench, its grading, the learner's state per learner + worksheet + bench name (`world.bench`), on the device and sealed with the progress, 60 kB | Keep. Learner-made groups go into this state |
| `cogita/worksheet/run/` (`LabBench.tsx`, `TaskRun.tsx`, `TaskList.tsx`, `LabAfter.tsx`, `WorkspaceShell.tsx`), `ui/FullFrame.tsx` | The worksheet around it: six tabs, task page, step cards, notebook with `take`, own bench after the deliverable | `TaskRun` mounts a `LabBench` **per task**. This is where ownership is turned round |
| `cogita/workspace/workspaceEvidence.ts`, `workspace.ts` (`readCriteria`) | Criteria with `weight`, `required`, `minimum`, `score`, `met`/`unmet`; conditions `finding, range, keywords, item, independent, assembled, before, any` | Extend: today **the criteria do not see what was done on the bench** |
| `cogita/CardFace.tsx` (field of form `number`), `GapAnswer.tsx`, `lesson/LessonHost.tsx`, `check.ts` (`tolerance`, `relative`, `sigFigs`) | Where a number is typed and judged | Gets the calculator (section 10); judging stays |
| `cogita/CodeAnswer.tsx`, `python.ts`, `pythonCode.ts` | Python question with visible and hidden cases, ✓/✗ per case | Not on the bench today; comes onto it (8.1) |
| Docs: `documentation/scene-module-format.md`, `documentation/cogita-workspaces/{SPEC,DESIGN,DECISIONS}.md`, `templates/cogita/zestawy-AI.md` (§1, §6, §11, §12), `templates/cogita/warsztaty-AI.md` | Format and guides | Update with the code |

How laboratories are really used (I looked through all knowledge bases): 11 laboratories. Eight in chemistry are text and questions without any computed scene, with 5 to 12 pieces per task. Only one, the blinker `@fiz/ark/migacz`, is simulated in all its tasks, and there every task has its own bench because `world.bench` is not set. The text kit is used nowhere yet. **The technology can do far more than the laboratories show, because the frame does not invite anybody to work with it.**

---

## 4. Everything is a template

**This is the most important rule of the whole work: nothing about a laboratory is hard-coded.** A laboratory comes into being through a **JSON import**. The import brings the templates, and the laboratory is put together from them. Not only the text and the tasks: also the toolbox, its categories, **what each tool does and which choices it offers**, the ways of marking, what counts as right, the messages, the help, the order of the tasks.

A template is written **once, in general terms, and used again**. It says *what something means* and *what can be chosen*. The app then produces it everywhere: in every task, on every object, on phone and desktop. **The author never writes where something stands**, in which row, how wide, or how it looks on a phone. A kit contains no positions, no pixels, no rows, no variant for small screens. That is described once, in the frame.

The repository already thinks this way for the parts of a scene: a **kit** is a JSON document, stands in `"kits"` of an import, has a lasting name (`"@lab/water"`), can be extended, and the originals that come with the app are documents like any other (`pages/motion/scene/kits.ts`). **Extend this one mechanism to the whole bench. Do not build a second one.** (The word "template" in the import format already means card templates; in the format we therefore stay with *kit*.)

### 4.1 What is code, what is JSON

| In the code: small, general, a closed list | In JSON: everything else |
| --- | --- |
| The frame: header, object, task line, toolbox at the bottom, at least 85 % for the object | Which categories, groups and tools the toolbox has, their words, icons, order, depth |
| The **basic steps** (4.3): the alphabet | **What a tool does**: which steps, on what, under which condition, with which choices |
| How a choice, a number field, a text field is drawn and operated | Which choices there are, from where, with which limits |
| How a finger marks, how a fill, a line, a letter, a frame is drawn | Which kinds of marks exist, what they take, how they look, who names them, what can be done with a mark afterwards |
| The language of expressions (`expr.ts`), the comparison of places | Constraints, margins, points, messages |
| The calculator (section 10) | Its keys, functions and constants for this question |
| Undo, storage, keyboard, screen reader, the words of the frame (*Help*, *Next*) | Objects, tasks, help, order, what is on the shelf |

Every number in this file that is a matter of taste (40 % tray, 12 groups, `fit` 0.6, `slack` 2, half points for *close*, the steps of help) is a **default in a template** (`bench-base`), not a constant in a component. It can be changed for one laboratory or one task.

### 4.2 A tool is described, not programmed

The kits already have this for parts: `actions` with `on`, `with`, `when`, `ask`, `set`, `move`, `do`, `say` (guide-kits §4.3, `pages/motion/scene/actions.ts`). *Pour* is not programmed anywhere; it is written down. **Do the same for every tool, on every object**: texts, marks, links, parts, program lines.

```jsonc
{ "kind": "tools", "ref": "@lab/tools", "tools": [

  { "id": "give", "label": { "en": "Give to someone else", "de": "Jemand anderem zuordnen", "pl": "Przypisz komu innemu" }, "icon": "swap",
    "on": ["mark"],                                                  // what it works on
    "ask": [{ "name": "who", "label": "To whom?", "choose": "groups", "new": true }],   // what can be chosen
    "do":  [{ "mark": "a", "in": "who" }] },                          // what happens

  { "id": "ohm", "label": { "en": "Resistance", "de": "Widerstand", "pl": "Opór" }, "icon": "value",
    "on": ["resistor"],
    "ask": [{ "name": "R", "number": true, "unit": "Ω", "from": "E12", "min": 10, "max": 1e6, "value": "a.R" }],
    "do":  [{ "set": { "a.R": "R" } }] },

  { "id": "same", "label": { "en": "All the same words", "de": "Alle gleichen Wörter", "pl": "Wszystkie takie same słowa" },
    "on": ["word"], "when": "len(alike(a)) > 1", "why": "This word occurs only once.",
    "ask": [{ "name": "who", "label": "To whom?", "choose": "groups", "new": true }],
    "do":  [{ "find": "it.lemma == a.lemma", "as": "all" }, { "mark": "all", "in": "who" }] }
] }
```

| Key | Says |
| --- | --- |
| `on`, `with` | on what the tool works: a kind of place (`word`, `phrase`, `verse`, `line`), a kind of part, a `mark`, a `link`; `with`: the second thing, if it needs one |
| `when`, `why` | the condition, and the sentence if it does not hold |
| `ask` | **what is up for choice.** `choose` from `groups`, `linkKinds`, `stock`, `shelf` or a written list (with `new`: may add one); `number` with limits and unit; `text`; `place` (tap somewhere); `yes`/no. Several one after another are possible |
| `do` | the basic steps, in order. All of them together are **one** step of undo |
| `keep` | stays in the hand after use (default: yes for marking, no for changing) |
| `say` | what is announced afterwards |

**The choice is drawn by the app**, always in the same way: few entries as chips, many as a list with search, a number with its unit and steps. The author only says what stands for choice.

**What can be done with a thing belongs to the thing.** A kind of mark, a kind of link, a kind of part carries `options`: the names of the tools offered when one is touched. A mark for persons: `["give", "note", "split", "remove"]`. A resistor: `["ohm", "turn", "note", "remove"]`. Written once, it is there for every mark and every resistor, in every task (section 6.4). `can.edit` of today's kits becomes such an option by itself.

### 4.3 The alphabet

Some things must be code, because somebody has to perform them. Keep them few and general; a tool is a small sentence made of them:

`mark` · `connect` · `insert` · `set` · `move` · `remove` · `renew` · `write` · `find` · `show` (view only: one group, a layer, a zoom level) · `open` (lay beside) · `take` (into the notebook) · `run` · `check` · `calculate` · `say`

An author can therefore make tools I have not thought of. If something cannot be written with them, add a **general** step or a general setting and name it in the final report. Never a special tool.

The text lab still has closed lists that belong into JSON: the three rules `sameForm`, `sharedWordsAcrossLink`, `unlinkedWordsInTarget` (`TEXT_RULES`) should become expressions over a word and its links, with today's three names kept as shipped presets.

### 4.4 The kinds of kits

| Kit | Says | Today |
| --- | --- | --- |
| scene kit | parts and how they behave, `actions` | exists; gets `options` |
| `"kind": "text"` | rule layers, link kinds, structures, dictionary | exists; gets `options` |
| `"kind": "tools"` | what tools do and what they offer (4.2) | **new**, grows out of `actions` |
| `"kind": "toolbox"` | the order: categories → groups → tools, by name | **new** |
| `"kind": "marks"` | ways of marking: what is taken, look (`fill`, `line`, `frame`, `badge`, `strike`), whether marks may overlap, whether the learner names them or the author, own fields (a reason, "sure / unsure"), `options` | **new** |
| `"kind": "checks"` | constraints with parameters and their messages, for example "every place of a target" or "both ends belong together" (section 7) | **new** |
| `"kind": "program"` | the lines a program can have (section 8.1) | **new** |
| `"kind": "lab"` | a whole method: tasks, toolbox, marks, checks, help, with **open places** for the material | **new** |

The last one matters most. **The method is the template, the topic is its parameter.** That is the same thought as "laboratories teach methods, not facts", now in the format.

One kit document may hold several of these together, so that a small laboratory does not need five files.

### 4.5 The templates live in the Cogita world

**A template is content, not code.** It is brought into the Cogita world and lies there, like towers, questions and stories. A laboratory uses **the templates of its world**, never the JSON file that lies in the code of the app.

- **Once per world**, not once per course and not once per laboratory. How electricity works is described once in this world and checked once. All laboratories of the world name this one description.
- **How it gets there:** by the JSON import. Either the import brings the kit written out in `"kits"`, or it says which of the app's originals it wants (for example `"kits": [{ "take": "electronics" }, { "take": "bench-text" }]`), and the import **puts a copy of them into the world** with `basedOn` and version. Nobody has to write them out by hand, and nobody has to bring them twice: if the world already has the kit, it is used.
- **The JSON files in the code** (`kits/*.json`, `bench-*.json`, `checks-base.json`, the key sets) are only **originals to copy from**. While the app runs, no new laboratory reads them (old ones that name an original directly keep working). So a change in the app can never change a laboratory that somebody has built.
- Today a scene may still name an original directly (`"kits": ["electronics"]`), and the check `scene.shippedKit` advises against it, for exactly this reason. **That advice is right.** Go one step further: at the import the app offers to put the copy into the world and to use it.
- **When there is a newer original**, the app says so and shows the difference (`kitDiff.ts` does this already). It never changes anything by itself; the owner takes it over or not.
- **A kit proves itself.** It carries small trials with what must come out: "18 kΩ and 47 µF blink every 1.2 s", "without a resistor the LED burns", "two marks may overlap". They run whenever the kit is brought in or changed. Whoever writes a laboratory does not have to check electricity again; he checks only his own task (`solved`, `samples`).
- **When a kit of the world is changed**, first its own trials run, then the `solved` of every laboratory in this world that uses it. What no longer works out is named before the change is taken over.
- **A laboratory only narrows:** which parts there are and how many, which values may be chosen, what is fixed, what is hidden at first, which tools are offered, and when a task is fulfilled. It **cannot change how something works**. If electricity should behave differently, that is a change of the kit, made in one place, with a trial.

### 4.6 Using again

- **Inside the world: named, not copied.** A laboratory names a kit of its world; when that kit gets better, every laboratory of this world gets better. Same words as in the kits today: `use` with `params`, `extend` for a small change, `version` and `basedOn` for what was copied from an original.
- **Nearest wins:** kit of the world → laboratory → task.
- **Originals have no privilege.** `bench-base`, `bench-text`, `bench-scene`, `bench-program`, `checks-base` lie as JSON beside `electronics.json` and are brought into the world in the same way. A copy under another name behaves the same.
- Tasks that come from a `lab` kit have stable ids, so that progress survives a new version of the kit.
- Kits may name kits. Circles are refused by the check. A missing kit or tool is reported at the import by its name; the learner never sees an empty toolbox without a word.
- Words in a kit as today: a string or `{ "en", "de", "pl" }`. Only the words of the frame stand in the locale files.
- **The import check tries every tool**: does it find something to work on in this laboratory, can each choice be made, do the steps run, does undo bring everything back?

### 4.7 What an import looks like

The shape matters, not the spelling. One import may bring kits and laboratories together; the next one only needs the names.

```jsonc
{ "kits": [
    { "ref": "@lab/persons", "kind": "marks", "name": "Persons",
      "marks": [{ "id": "person", "takes": ["word", "phrase", "verse"], "look": { "fill": true, "badge": "letter" },
                  "named": "learner", "overlap": true, "max": 12, "options": ["@lab/tools#give", "note", "split", "remove"] }] },

    { "ref": "@lab/compare-toolbox", "kind": "toolbox", "extend": "bench-text",
      "categories": [
        { "id": "group", "label": { "en": "Persons", "de": "Personen", "pl": "Osoby" }, "icon": "group",
          "tools": [ { "each": "groups" }, { "new": "@lab/persons#person" }, "only", "@lab/tools#same", "check" ] } ] },

    { "ref": "@lab/compare-texts", "kind": "lab", "name": "Compare two texts", "toolbox": "@lab/compare-toolbox",
      "params": [ { "name": "main", "type": "text" }, { "name": "source", "type": "text" }, { "name": "actors", "type": "targets" } ],
      "tasks": [
        { "id": "who",    "text": "Who acts here? Make a group for every person.", "lay": ["main"], "check": { "use": "every-place", "params": { "of": "actors" } } },
        { "id": "taken",  "text": "What does {main.label} take from {source.label}, and what is different?", "lay": ["main", "source"] },
        { "id": "alone",  "alone": true, "text": "…" } ] }
  ],
  "worksheets": [
    { "ref": "@bib/ark/nazaret",       "use": "@lab/compare-texts", "params": { "main": { "…": "Łk 4,16-30" }, "source": { "…": "Iz 61,1-2" }, "actors": { "…": "…" } } },
    { "ref": "@his/ark/constitutions", "use": "@lab/compare-texts", "params": { "…": "two paragraphs" } }
  ] }
```

Two laboratories, one method, no line of code. A laboratory may also be written out in full as today; `use` is an offer.

---

## 5. The screen

One frame for every object and every size. From top to bottom:

1. **Object header** (one row, about 40 px, part of the bench): name of the object with ▾ (opens the shelf), run/pause if the object runs, undo, redo, zoom. A second object has its own header with ×.
2. **The object.** Everything that is left.
3. **Task line** (one row, about 48 px): dots for all tasks (filled = done, ring = now), "2 of 3 works" where there is something to measure, the task in one or two lines, and on the right the calculator (when the task has one) and **Help**, or **Next** as soon as the task is done.
4. **Toolbox** (one row, about 60 px): up to five categories, icon **and** word, all of them from the toolbox kit.

Rules:

- Rows 1 and 2 together get **at least 85 % of the height** on 390 × 844 and on 1280 × 800 with the tray closed (without the system's safe area). Write a check for this.
- With a tray or panel open, the object still gets at least half of the height (a third while the calculator is open), and the place being worked on is scrolled into the part that remains visible.
- **Phone on its side:** task line and toolbox share one row. No side column.
- **Desktop:** the same frame, bottom rows centred, limited in width. More width means more object and more tools per tray row, never a column.
- Two objects beside each other are *not* a sidebar; both are the work surface (section 8).
- When the keyboard is open, only the field that is being typed into stays above it (`visualViewport`); the toolbox waits.
- The bench is a full-screen application; it fills the stage, and no page scrolls behind it. The bench is a place in the one stage (part C); Back closes first an open panel, then leads out to where the laboratory lies in the world.

**Three things can be unfolded, all from below:**

| | Asks | Closed | Open |
| --- | --- | --- | --- |
| **Tasks** | What am I supposed to do? | the task line | the list or the tree, over at most half of the bench |
| **Toolbox** | With what do I do it? | the row of categories | the tray |
| **Properties** | What is this thing, and what can I do with it? | a chip at the lower edge of the object: `R4 · 18 kΩ`, `Listeners · v. 28` | in the place of the tray: its values, to read and to change, and its options (6.4) |

Only one of them is open at a time. Properties belong to the thing that was touched; without a touched thing there is no chip.

**The six tabs of the workspace disappear while the bench stands.** Nothing gets lost; every one has its place:

| Today's tab | On the bench |
| --- | --- |
| zlecenie (brief) | top of the task list; shown once at the first opening |
| zadania (tasks) | task line, tap opens the list |
| materiały (resources) | shelf (**Beside**) |
| metody (methods) | **Help** |
| notatnik (notebook) | **Note** |
| wynik (deliverable) | last entry of the task list |

Worksheets without any bench keep today's shell, inside the one stage (part C); they too are entered through their building on the map. What is in them is not changed in this work.

**Questions inside a task** (a number, a sentence, a choice) are answered in a panel that rises from the task line, one question at a time, with the object visible above it.

---

## 6. The toolbox

This is the heart. **Its behaviour is code, its content is a kit.** The movement is always the same: **category → concrete tool → work on the object → quickly to another tool or back.**

### 6.1 Level one: up to five categories, always in the same place

The table shows what the **original** toolbox kits contain (`bench-text`, `bench-scene`, `bench-program`; the last four categories come from `bench-base`). They are good defaults, not a rule: a laboratory may rename, replace, reorder or leave out every one of them.

| Place | Text | Circuit | Program |
| --- | --- | --- | --- |
| 1, the object's own | **Find** (Suchen / Szukaj) | **Parts** (Teile / Części) | **Blocks** (Bausteine / Bloki) |
| 2 | **Group** (Gruppieren / Grupuj) | the same | the same |
| 3 | **Connect** (Verbinden / Połącz) | the same | the same |
| 4 | **Beside** (Daneben / Obok) | the same | the same |
| 5 | **Note** (Notieren / Notuj) | the same | the same |

Never more than five; the import check refuses a sixth. What does not fit goes into the tray of a category under a small heading (circuit: *Parts* contains *Measure*; text: *Find* contains the rule layers such as "same words"). Within one laboratory the places never change.

### 6.2 Level two: the tray

A tap on a category opens its tray directly above the toolbox. How deep it goes is said by the kit:

- **Flat is the normal case:** category → tool. Up to about twelve tools stand directly in the tray, with small headings between them. Seeing twelve things at once is faster than opening three drawers.
- **Deeper for large laboratories:** category → group → tool. A tool group opens *in the same tray*: its content is replaced, on the left stands "‹ Persons" to go back. Nothing flies out to the side, nothing covers anything else. Three levels are the limit.
- **Depth must not cost anything in daily use:** each category remembers its last tool, however deep it lies, and "recently used" stands in front. One finds a tool once through the levels, afterwards it is one tap away.
- When a toolbox holds many tools (default: from 25 on), the search field in a tray searches all categories, not only this one.
- The import check gives advice: a group with only one tool, more than twelve tools without headings, a fourth level (refused).
- **Growing with the laboratory:** a toolbox may say from which task on a category or group appears (`from`), so that a large laboratory begins small. What has appeared stays.

The tray itself:

- **Low or high** is decided by the frame from the number and size of the tools; no kit says anything about rows.
- **Low tray** (one row: groups, link kinds, find field). It **stays open** while one works, because one changes often between its tools.
- **High tray** (several rows: parts, blocks, shelf). It **closes by itself when something is taken**, so that the object is free again. At most 40 % of the height; with more than twelve entries it has a search field and "recently used" in front.
- A second tap on the category closes the tray. A tap on another category changes it. A tap on the object works on the object and does not swallow the tap just to close the tray.
- Tools that cannot be used now stay visible and say why ("no piece left", "choose a place first"). They do not vanish. The kit gives the condition and the sentence (`when`, `why`).

### 6.3 The hand

At any moment there is one tool in the hand, or none.

- **None:** touching the object looks and selects. This is the starting state.
- **Each category remembers its last tool.** A tap on *Group* gives me my last group at once and shows the tray. From Connect back to "Listeners" is therefore **one** tap.
- **Back to the previous tool:** a tap on the hand chip's ⇄, or `X` on the keyboard. It swaps the last two tools.
- **Put it down:** × on the chip, or Esc. Esc works outwards one step at a time: running action → tool → selection → panel.
- **The state is visible in at least two places**: the lit category, and a chip at the lower edge of the object with letter, colour and name (`L · Listeners ⇄ ×`). On a desktop also the cursor. Most errors with tools in hand come from not seeing which one is active.

### 6.4 Two ways, both work

- **Tool first:** take "Listeners", then mark ten places one after another.
- **Thing first:** touch a word, a mark, a link, a part or a line; where the tray opens, its **properties** appear: its values and its options. This is a second, small toolbox that belongs to the thing: give this mark to somebody else, change the ohms, turn, split, write a reason.

Both use the **same tools from the same kits**. What is offered for a thing stands in its kind (`options`, section 4.2), written once. The options stand in the order of the kit and never change their places; the first four are visible, the rest behind "More". A tool that asks for something shows its choice in the same row (chips, a number, a field) and is finished with one tap; no dialog. Several things selected together show the options they have in common.

### 6.5 Free selecting in a text

- Tap a word: the word. Tap a verse number: the verse.
- With a marking tool in hand: **drag sideways marks, drag up or down scrolls.** Without a tool a drag always scrolls. Two fingers always scroll and zoom.
- Every marked piece has two handles; pulling one makes it longer or shorter. A tap on the first word and then on the last does the same without dragging.
- Long press may stay as an extra way. It may be **nowhere the only way**.
- Pieces may lie on top of each other. One word can belong to two groups; show both (colour + line, and the letters).
- Never by colour alone: letter and line style as today.

### 6.6 Groups made by the learner

- What a group is comes from a `marks` kit: what it takes, how it looks, who names it, how many, and what can be done with a mark afterwards. What the original does is described here.
- New group = name + colour + letter; colour and letter are proposed, the name can be changed at any time. At most 12.
- Its members are **addresses in any object**: words, parts, lines. The same tool everywhere.
- **Only this one** shows one group and lets the rest go pale. It is a view: nothing is changed, and it is switched off just as fast.
- **Check** stands in the same tray (section 7).
- An author *may* still give categories (existing labs do). Then they lie in the tray as prepared groups. The new normal case is an empty tray.

### 6.7 Everywhere

Undo and redo always, for everything including groups and links. Targets at least 44 px. For each drag a tap, for each tap a key (keep what `TextLab` and the scene already do; `1`–`5` for the categories, `/` for Find). Focus visible, roles and names for screen readers, changes announced in the existing live region. `prefers-reduced-motion` respected. The five words in English, German and Polish must fit on 360 px without being cut.

### 6.8 In the code

The bench must know neither what lies on it nor what is in the box nor what a tool does. Toolbox and tools are **read** from kits, and the object says which basic steps it can perform. Roughly like this (names are yours to improve, the separation is not):

```ts
/** A place in an object: words of a text, a part or terminal, a mark, a link, a line of a program. */
type Address = { object: string; at: unknown };

/** The alphabet (4.3): the only list of actions in the code. */
type Step = { mark: string; in: string } | { connect: [string, string]; as: string } | { set: Record<string, string> } | { find: string; as: string } | …;

/** Read from a kit. No component contains one of these. */
interface ToolSpec {
  id: string; label: string; icon?: string;       // words already in the reader's language
  on: string[]; with?: string[];
  when?: Expr; why?: string;
  ask: Ask[];                                     // what is up for choice; drawn by ONE component for all tools
  do: Step[]; keep: boolean; say?: string;
}
/** The tree of the toolbox: a node is a tool, or a group of nodes. */
type ToolNode = { tool: ToolSpec } | { id: string; label: string; icon?: string; nodes: ToolNode[] };

interface BenchObject {
  id: string; name: string;
  steps: ReadonlySet<string>;                     // which letters of the alphabet it can perform
  perform(step: Step, names: Record<string, Address[]>): void;
  kindsAt(at: Address): string[];                 // 'word', 'verse', 'mark', 'resistor', 'line' …
  options(at: Address): ToolSpec[];               // from the kind of the thing, never from the component
  find(query: string): Address[];
  reveal(at: Address): void;                      // scroll or zoom there
  selection(): Address[];
  zoom: { levels: number; set(level: number): void; fit(): void };
  words(at: Address): string;                     // "Łk 4,28: all were filled…", "R4", "line 3"
}
```

One function runs a tool (condition → choices → steps → one entry of undo), one component draws choices, one draws the toolbox. If you find yourself writing `if (kind === 'text')`, `if (category.id === 'group')` or `if (tool.id === 'give')` in the bench, the cut is in the wrong place. The check says it when a tool uses a step the object cannot perform.

---

## 7. Constraints: free to select, honest to judge

The learner may select whatever he wants. The author does not write down *the* answer but **what a good answer must fulfil and how much room there is**. Each constraint has two halves: *when does it apply?* and *what must then be true?* What no constraint speaks about is **not judged**, and that is said openly.

### 7.1 The verdicts

`right` · `close` · `wrong` · `not yet` (nothing there to judge) · `not judged` (the author said nothing about it; never red, never costs points).

### 7.2 Places with a margin

A text answer is judged by **places**, not by characters. Extend `sceneTask` with `targets` (the spelling is a proposal, the meaning is fixed; use the existing segment addresses; the word numbers here are only illustrative):

```jsonc
"targets": {
  "listeners": {
    "places": [
      { "id": "eyes",  "text": "lk", "loc": "Łk 4,20", "words": [14, 22] },
      { "id": "awe",   "text": "lk", "loc": "Łk 4,22", "words": [1, 9] },
      { "id": "anger", "text": "lk", "loc": "Łk 4,28", "words": [1, 8] },
      { "id": "drive", "text": "lk", "loc": "Łk 4,29", "words": [1, 7] }
    ],
    "also": [{ "text": "lk", "loc": "Łk 4,16-17" }],  // may be in it, need not
    "not":  [{ "text": "lk", "loc": "Łk 4,18-19" }],  // would be a misunderstanding
    "fit": 0.6, "slack": 2
  }
}
```

How a place is compared:

1. **Only words count.** Full stops, commas, quotation marks and spaces never matter, whether they were taken along or not.
2. Up to `slack` words **too many** at each end are free (default 2). "And", "the", "then" at the edge decide nothing. Too few words are covered by the next rule.
3. After that, overlap = common words ÷ all words of both. From `fit` (default 0.6) on, the place is **found**; from half of `fit` on it is **close** ("nearly: you took too much"); below that, not found.
4. A whole verse that contains the place counts as found when the kit works by verses or the place says `"whole": true`. Otherwise it is always close, whatever the overlap says: "Which words is it exactly?"
5. Touching `not` makes the group *close*, never right, and names the reason.
6. Words outside of `places`, `also` and `not` are *not judged*.

**The learner's groups are matched by their content, never by their name.** The group that covers most places of a target is the one that is meant; no group serves two targets. If the name matters, that is its own, weak constraint. If the learner split one target into two groups, say so kindly instead of failing both.

### 7.3 The lines of the goal

Extend the existing `goal: [{when, label}]`. Old lines stay valid and mean `level: "must"` with one point.

```jsonc
"goal": [
  { "id": "persons", "when": "count(groups()) >= 2", "label": "You have made at least two groups", "live": true },
  { "id": "listeners", "about": "made('listeners')", "when": "found('listeners') >= 4", "close": "found('listeners') >= 2",
    "label": "Listeners: all their places", "points": 4,
    "say": [ { "text": "Something is still missing near the end." },
             { "place": { "text": "lk", "loc": "Łk 4,28-29" } },
             { "text": "They act once more, and this time not only with their eyes." } ] },
  { "id": "attendant", "when": "found('attendant') >= 1", "level": "bonus", "points": 1, "label": "You also saw the attendant" }
]
```

| Key | Meaning |
| --- | --- |
| `about` | when the line applies at all; otherwise `not yet` |
| `when` / `close` | right / nearly right (looser condition, half of the points unless `"closePoints"` says otherwise) |
| `level` | `must` (default; needed to be done) · `should` (counts, does not block) · `bonus` (can be got, need not be) · `never` (if true, something is wrong; blocks) |
| `points` | default 1; `should` and `must` make up the full score |
| `live` | ticks itself while one works. Default: yes for measured things (simulation, tests, counting), **no** for judgements about a text, because otherwise one finds the answer by trying |
| `say` | help in steps, from vague to concrete |

**Bonus is never part of the denominator.** Show "7 of 8" and beside it "+1". Whoever has not found the bonus does not learn that he failed at something; afterwards he may be told that there was more to see.

For numbers the existing `near`, `between` and ranges are the margin; `close` works with them too. For circuits and programs judge **behaviour**, never "part X at spot Y". This is already the rule of guide-kits §1: the object answers, not a key. For links: both ends are judged like places; the direction does not matter unless `"directed": true`; the kind only if the line names it.

### 7.4 Check and what it says

- **One message at a time**, the most important one: a violated `never`, then `must`, then `should`. Under it, what is already right. Always first say what is right.
- The help of `say` gets one step more concrete per check, **but only if the learner has changed something since**. Pressing Check five times gives five times the same answer.
- A verdict belongs to a state. When the state changes, the line goes grey ("changed since the last check") instead of keeping an old ✓.
- Never show the words of the solution before the task is finished. After it, the solution can be laid over the learner's own work (this exists: `ghost`, `LabAfter`).
- Default sentences for all verdicts in the locale files, in three languages, generated from the comparison: "two words too many at the beginning", "one place is still missing", "this belongs to somebody else". An author's `say` replaces them. A laboratory without any `say` must still give useful answers.
- Tone: like a good teacher standing beside the table. No "Wrong!", no red flood, no penalty for checking. The number of checks and helps is recorded, not shown as blame.

### 7.5 Points reach the assessment

Add a condition to `Condition` in `workspace.ts` / `workspaceEvidence.ts`, for example `{ "goal": "@x/question", "line": "listeners" }` or `{ "goal": "@x/question", "points": 6 }`, so that the existing `weight`, `required`, `minimum`, `score` and `independent` work with what was done on the bench. No second points system.

### 7.6 Authors test their constraints

Next to `solved` allow `samples`: small states with the expected verdict, `[{ "text": {…}, "expect": { "listeners": "close" } }]`. The import check replays them. It should warn when a target has no sample that is only *nearly* right, because that is where unfair constraints hide. `solved` must reach the full score.

### 7.7 Constraints are templates too

The same demands return in every laboratory: "every place of a target", "both ends belong together", "at least three examples", "in the right order", "blinks between 0.8 and 1.2 s", "this intermediate result appears in the calculation". Write each **once** as a constraint with parameters in a `checks` kit, with its default margin and its messages, and use it by name:

```jsonc
{ "use": "every-place", "params": { "of": "listeners" }, "fit": 0.5, "points": 4 }
```

The original `checks-base` contains the usual ones. They are written in the same language an author has; if one of them needs something an author cannot write, the language is missing something.

---

## 8. Several objects

- **Beside** opens the shelf: all resources of the worksheet plus what the object offers (graph of an LED, second text, wiring table).
- The first object stays. The second is laid **below it on an upright phone, beside it on a wide screen**. A movable divider; double tap on it: half and half. At most two at once; choosing a third replaces the second, and each keeps its place.
- Each object scrolls and zooms by itself. A tap on a link number brings the *other* object to the other end.
- Zoom in three meaningful levels, not only size. Text: overview (verse numbers and colour bands of the groups) · reading · close (one verse with handles and notes). Circuit: everything · area · part with values. Reading size at least 17 px, no horizontal scrolling in a text at any level.

### 8.1 The program as an object

You need no proposal and no yes from me for this; build it like this, and write into `DECISIONS.md` where you had to deviate.

- A program is a **list of lines**. Each line is a statement from a kit (`"kind": "program"`): words with places for values, and what it does. Shipped: *set … to …*, *wait … s*, *wait until …*, *repeat … times / always*, *if … otherwise*, *end*. A statement is described like a tool (4.2), not programmed.
- It **controls things that lie on the bench**: lamps, a motor, a counter in a scene. "Traffic light cars: red" sets a value of a part. A program without a scene writes into a small table of values.
- It runs in the time of the scene, step by step, in the worker, with a limit on steps. The line that is just working is marked. A program that never waits is stopped with a sentence, not with a frozen screen.
- **Checked by the same goal language**: what must hold over time ("never both green", "at least 5 s"). Lines tick themselves after every change, measured by a fresh run.
- On a phone lines are inserted, moved and removed by tapping; nobody has to type code. Groups, notes and links work on lines like on words.
- **Python questions** (`CodeAnswer.tsx`, `python.ts`) lie on the same bench as an object with a text editor; their cases are the goal lines. The runner stays as it is.

---

## 9. A laboratory is a workbench with several tasks

That is the whole definition. On the bench lies the thing; beside the tools and the properties there are the **tasks**, which one can unfold to see what one is supposed to do.

### 9.1 Tasks

- **A change of task changes nothing on the bench.** Groups, links and positions stay. Only `"fresh": true` empties it.
- **The tasks form a tree.** "Before you can do this, you must have done that": this exists (`needs`) and stays. Several tasks can be open at the same time, then the learner chooses. A locked task is visible and says what is missing.
- Tap on the task line: the list opens over the bench, over at most half of it. Done tasks with ✓, can be opened again; the present one unfolded with what is to be done, line by line; open and locked ones readable. It can be shown as a list or as the tree (`TaskList.tsx` has both). A tap on the object closes it.
- Unfolded, a task says: what it is about, **what must be fulfilled**, what is already fulfilled, what help there is.
- **"I have done this": Check.** The learner decides when a task is ready and has it checked. What can be measured ticks itself while he works (7.3); the rest is judged at Check. Then the task is done or he reads what is still missing.
- Done stays done, also when he goes on building and something from before no longer holds. The last task looks at the whole.

### 9.2 Kinds of tasks

| Kind | What the learner does | Judged by |
| --- | --- | --- |
| **work** | builds, marks, connects, programs on the bench | the goal lines (section 7) |
| **questions** | answers a small questionnaire | the questions themselves, as everywhere |
| **write** | writes down an observation, a reason, a result | taken into the notebook; graded only where criteria exist |

A task may mix them, as `content` does today.

**Questions as a gate:** "Before we go on, show that you know this." Such a task names questions **that already exist**, from towers and groups, and says how many must be right (`"pass"`, default: all). Nothing is written twice. A wrong answer brings the help it has everywhere, or the way to its tower and back (C.5). The answers count for their groups and towers.

### 9.3 Questions: with what they are linked, and where they are asked

Questions live in their world. A laboratory uses them, and it brings its own. **Two statements, independent of each other, can be combined freely:**

- **linked with:** nothing · a group · a tower · both
- **asked:** only in this laboratory · also outside

| Example | Linked | Asked | Today |
| --- | --- | --- | --- |
| "Which part did you exchange?" makes sense only here | nothing | only here | **the import refuses it** (`layer.boundNoGroup`, a `must`) |
| "Read the voltage off your circuit" belongs to the group *Voltage* | group | only here | possible, if the group has a normal question (`layer.boundNoBase`) |
| "Build a circuit that blinks" | group | here and in reviews | laid out in the code |
| "What does a capacitor do?" | tower | everywhere | possible |

- Allow all of them. For a question of a laboratory, a missing group and a group without a normal question are **no longer errors** that block the import, but notes: "counts only in this laboratory" and "this group cannot be reviewed outside". For stories and classes the rules stay as they are.
- **A right answer in the laboratory counts for its group and its tower**, also when the question is never asked outside. Without a link it counts for the laboratory only.
- Any question may be answered on a bench, also one that never belonged to a laboratory (for example the third row in a review). Then the bench comes with this one task (part D, 6).

### 9.4 Help

- **In steps**, the same everywhere (the steps and their order are a default in `bench-base`): (1) *the place*: the object moves there; (2) *a search*: Find opens with a word; (3) *a hint* (`hints`, methods, `teach`), also as a way to the tower and back; (4) *show me*: the solution of this step, recorded as not independent. The learner decides about each step. Offer step 1 quietly when somebody has checked several times without progress; do not push it.
- **The last task is done alone:** `fresh`, no help beyond (1), only the list of what must work. Give it its own mark in the format (`"alone": true`), so that the guides can demand it and the check can warn when a laboratory has none.
- **One laboratory can require another:** add `requires: ["@x/ark/other"]` on the worksheet, with a link that can be opened. A recommendation the learner can override, no hard wall.

---

## 10. The calculator

This is the **one tool that is really built into the app**. It is not only for laboratories: it is there **for every question** in Cogita that needs it (cards, stories, worksheets, lessons, laboratories), opened with one tap. I found no calculator anywhere in the repository; it is new.

It is not a copy of a pocket calculator with one number in a window. It is a **strip of paper**: every calculation stays there as a line, and the lines are connected.

### 10.1 The experience

*A wheel has a radius of 35 cm. How many metres does the bicycle travel in 200 turns?* Next to the answer field stands a small button **Calculator**, because a number is asked for. I tap it; it rises from below. The question and the answer field stay visible above it.

I type `2 × π × 70` and Enter. The line stays: **① 2 × π × 70 = 439,82**. I drag the 439,82 into the new line and type `× 200`: **② ① 439,82 × 200 = 87 964,6**. Then **③ ② 87 964,6 ÷ 100 = 879,65**. I drag the 879,65 into the answer field.

Then I notice: 70 is the diameter. I tap line ① and turn 70 into 35. Line ① becomes 219,91, and **② and ③ follow by themselves**: 43 982,3 and 439,82. For a moment I see the old values crossed out beside the new ones, so I notice what my mistake did. The answer field, not yet checked, shows 439,82. I did not type anything a second time.

### 10.2 The lines

- Every calculation is **saved by itself** as a line, with a number. No "M+" key. A line can get a name ("circumference").
- A result can be **dragged**: into the line being written, into an older line, into the answer field or a gap, into the notebook, onto the value of a part on the bench. In the other direction numbers can be dragged *into* the calculator: from the given data of the task, from the notebook, from a part, from an earlier answer.
- **Dropped between two signs it is inserted; dropped onto a number or a value it replaces it.** So one can also put a new result by hand in the place where the old one still stands.
- For every drag a tap: tap a result, and it goes to where the cursor is. With the keyboard: arrow up through the lines, Enter inserts.
- An inserted result is **linked, not copied**: a small chip with the number of its line and its value. If the line changes, everything that depends on it is calculated again. A tap on the chip offers "keep this number", which cuts the link.
- Every line can be edited at any time. Undo and redo as everywhere.
- A line cannot depend on itself; say so in one sentence instead of allowing the drop. If a line that is used elsewhere is deleted, its value stays there as a plain number.
- Errors in words, at the line where they happen: "Division by zero". Lines that depend on it wait: "needs ①". Never `NaN`.
- The answer field follows its line **until it is checked**; after that it is fixed. If the learner types into it, the link is cut. **Rounding is the learner's task:** what arrives is the number as displayed, and `sigFigs` and `tolerance` judge as today.

### 10.3 Which keys

The calculator shows **what the question needs**, not everything it could do. That is data:

```jsonc
"calculator": true                      // the keys of the laboratory or the base, else "school" as the world has it
"calculator": "basic"                   // + − × ÷ ( ) x² √ and the decimal sign
"calculator": { "keys": "school", "also": ["sin", "log10"], "constants": [{ "name": "g", "value": 9.81, "unit": "m/s²" }] }
"calculator": false                     // mental arithmetic
```

- It may stand on a question, a laboratory, a worksheet or the settings of a base; the nearest wins. The key sets themselves (`basic`, `school`, `science`) are JSON like kits: originals in the app, used from the world.
- **Normally the author writes it down**, in the question or in the kit the question comes from: with or without calculator, and which keys. The guides and all examples do it that way.
- **If nothing is written down, one simple rule holds:** whenever a number is asked for, the calculator is there; otherwise it is not. "A number is asked for" means every place where the learner has to enter one: a question of form `number`, a gap whose answer is a number, a number field in a scene or a lesson. The rule is the same everywhere, also in contests; there is no hidden exception.
- **Both can be changed:** `false` takes it away where a number is asked for (mental arithmetic), `true` or a key set brings it in where none is asked for (for example "Which of the two offers is cheaper?").
- The import check mentions, as advice and not as an error, number questions where nothing is written down, all together in one line: "12 questions ask for a number and do not say whether a calculator is allowed; they have one."
- The import check warns when the keys do not fit: the solution or the `let` of a generated question uses `sqrt` or `sin`, and the calculator does not have it.

### 10.4 On the screen

*(2026-12-27, the owner: outside the workbench there is no answer field above the strip any more, and every question has its own strip — DECISIONS.md WB-CALC-23.)*

- Opens from the bottom, never beside. In a laboratory its button stands on the right of the task line, because it belongs to the task and not to the object; a toolbox kit may offer it as a tool too (`calculate`).
- While it is open, the question shrinks to its answer field directly above the strip. On a phone the calculator takes at most half of the height; a text or circuit above keeps at least a third.
- Two parts: the strip (the last two or three lines visible, scrolls up to the older ones) and the keys. The keys can be folded away, then only the paper remains. Its own keys, so the phone's keyboard does not come up; on a computer simply typing works, including `*`, `/`, `^`, `sqrt`.
- It stays open when the next question comes, if it was open. A thin line with the name of the question separates the calculations.
- Dragging must not fight with scrolling the strip: start on the value itself, with a clear lifted state and lit targets. `@dnd-kit/core` is already a dependency.

### 10.5 How it calculates

- Use the existing language in `pages/motion/expr.ts` (`compile`, no `eval`). A line is a list of tokens, not a string, so that links survive and a comma stays a comma.
- Decimal sign as in the language of the app; both signs are understood when typed. Results are kept in full and shown with about ten significant digits: `0,1 + 0,2` shows `0,3`. Very large and small numbers as `6,67 · 10⁻¹¹`.
- Angles: `expr.ts` calculates in radians; a school calculator starts in degrees. Show the unit of angles on the display as soon as such a key exists.
- Beware: `%` in `expr.ts` is the remainder, on a calculator it is per cent. Decide once how `200 + 10 %` is read, write the line so that one sees it, and put it into the guide.
- Units are shown as a reminder on a value that comes from the task or a part, but the calculator does **not** calculate with units in this work. (`core/quantities.ts` would be the place later.)

### 10.6 Keeping and judging

- Lines belong to the learner and are kept like the bench: at once on the device, sealed with the progress, one strip per laboratory; outside a laboratory the strip of the session, with the present question on top. Limit the size as `benchStore` does.
- With an answer, keep the lines that led to it. Afterwards the learner sees his way beside the solution.
- **Constraints may read the lines** (section 7), so that a good way counts even when the last number is wrong: "Your first step is right. Look at the second one." Because the lines are linked, a consequential error can be recognised too: put the right value into the wrong line, and if the result is then right, only that one step was wrong. Say it like that. Build it; if it cannot be done reliably, the row in the ledger says why.

### 10.7 In the code

A pure model without interface (`cogita/calc/calcModel.ts`: tokens, links, order of calculation, reading and writing) and one component that every number field can open: the field in `CardFace.tsx` (form `number`), gaps, the slots in `lesson/LessonHost.tsx`, questions on the bench. One place that connects a field with the calculator, not four copies.

---

## 11. What the research says, and what follows from it

I looked for how others build such things. You do not need to read all of it, but keep these decisions.

- **Tools in hand** cause errors when the state is not visible; use two strong signals and real names. → hand chip + lit category. <https://www.nngroup.com/articles/modes/>
- Tools that are active only while held avoid these errors but are hard to discover. → allowed as an extra, never the only way. <https://www.nngroup.com/articles/spring-loaded-modes/>
- In a comparison of ways to change mode on touch screens, long press was much slower than the others. → no long press as the main way. <https://doi.org/10.1145/3025453.3025865>
- Adobe describes for Premiere on the iPhone: tools at the bottom that unfold only when needed, labels on everything, the picture never covered. → bottom toolbox, words under icons, tray instead of panel. <https://adobe.design/ideas/behind-the-design-adobe-premiere-on-ios>
- **Flat or deep?** Studies of menus agree fairly well: broad and shallow is found faster than narrow and deep, and grouping by meaning helps; two to three levels are the useful limit. → flat by default, headings, a third level only for large laboratories, and the last tool remembered. <https://www.humanfactors.com/newsletters/breadth_vs_depth_we_revisit_this_question.asp>, <https://www.cs.umd.edu/users/ben/papers/Zaphiris2002Expandable.pdf>
- **Blockly** separates category and flyout; a horizontal toolbox suits few entries, long lists get a search. → five categories, low and high tray, search from twelve on. <https://developers.google.com/blockly/guides/get-started/workspace-anatomy>
- Blockly's education notes: learners skip long instructions and click modal windows away unread; short text that stays visible and does not cover the work is better. → task line, no dialogs. <https://docs.blockly.com/guides/design/education/>
- **Constraint-based tutors:** a constraint = when it applies + what must hold + a message; it suits open tasks without one correct way, and one violated constraint is dealt with first. → section 7. <https://link.springer.com/article/10.1007/s40593-020-00218-y>
- **People do not mark the same words either:** in one study the annotators agreed well with each other and still matched the reference only in part. → comparing word for word would be unfair; margin and `fit`. The default 0.6 is my starting value from such figures, not a law; keep it adjustable per target. <https://arxiv.org/pdf/2505.22848>
- **Soulver**, a notepad calculator, has the lines this calculator needs: a result is dragged or double-clicked into a later line, and when an earlier line is edited, the lines that use it are calculated again. → section 10.2. <https://documentation.soulver.app/documentation/line-references>
- A review for the English exam regulator Ofqual: learners get used to tools on the screen but remain slower with them than with the real thing, more so when a sign needs several clicks, and with formula editors they tend to leave out intermediate steps. It also says that there is little research on calculators on screen. → few keys, real keyboard, the strip writes the steps down by itself, stays open between questions. <https://www.gov.uk/government/publications/making-sense-of-mode-effects/making-sense-of-mode-effects>
- Immediate marking of errors invites trial and error, and learners often do not notice when they need help. → Check on demand for judgements, help grows only after a change, quiet offer of help.

---

## 12. How to work

### Rules of this repository (they apply without exception)

Read `CLAUDE.md`, `documentation/ARCHITECTURE.md`, `documentation/LOCALIZATION.md` and `documentation/cogita-workspaces/AGENT-RULES.md` first. In particular:

- Work on main, leave the changes uncommitted. No commit, push, stash or deploy.
- The local backend writes to **production**. Never write to the production database; if a database is needed, LocalDB only. Do not touch `docs/`. Do not edit applied migrations.
- No visible text in code: `useT()` and `frontend/src/locales/{en,de,pl}/`, same keys in all three. I suggest new files `bench.json` for the frame and `calculator.json`. Words of tools, categories, marks and constraints stand in the kits, in the three languages.
- Sizes, radii and z-index through `--wk-*` tokens; the counts in `style-baseline.json` may fall, never rise.
- **Old laboratories must keep working**: scenes on slides and in explanations unchanged; old goals, kits and stored bench states readable without migration. A learner must not lose what he has built.
- Examples in docs and checks are small and neutral. Do not write whole courses and import nothing into a knowledge base.
- After changes that feed the import formats run `node scripts/ksiazka-guide.mjs`, `node scripts/import-formats.mjs`, `node scripts/import-check-bundle.mjs`, in this order. Known failing checks are listed in AGENT-RULES; do not count them as yours, and do not add any.

### The order of work: no stops

One package after the other, without waiting. After each: checks green, ledger updated, pictures at **390 × 844, 844 × 390, 1280 × 800** (Polish, because its words are long; one also at 360 px), **looked at by yourself**, and what is ugly or cut off repaired. Keep the pictures; they are proofs.

| Package | Contents | Done when |
| --- | --- | --- |
| **0. Tutorial, ledger** | Part A. The ledger. `WORKBENCH.md` brought into line with parts C and D | The check for tour and arrow passes; every number stands in the ledger |
| **1. The stage** | C.3 to C.5 as a contract: one stage, places, enter / leave / detour, Back, header, addresses. The full-screen layers listed in C.2 go into it | One place in another place in a page module works, with Back and state; there is never more than one stage |
| **2. The bench, from kits** | One bench per worksheet, above the tasks, **as a place**; object header, object, task line, toolbox, tray, hand, options of the touched thing, task list. Tasks, toolbox and properties unfold from below. Toolbox and tools are read from kits from the first line; the originals written as JSON and brought into the world by the import, with their trials (4.5). Existing tools of scenes and texts written down as `tools` kits, the inspector as `options` of the parts. Old columns, sheet and `ThumbBar` removed | The blinker and a small text lab run in the same frame on all sizes; the 85 % check passes; changing the task leaves the bench as it is; a toolbox with other categories and one new tool come in through an import |
| **3. The calculator** | Section 10, for all number fields | The story 10.1 works on a phone and with the keyboard, in a normal question and in a laboratory; its cases below pass |
| **4. The learner's own groups** | `marks` kits; new/rename/colour/remove, free selecting (6.5), Only this one, Find, on text **and** parts; undo; stored | Story 2.1 up to Check works with touch emulation; scrolling and marking do not get in each other's way |
| **5. Constraints** | `targets`, extended `goal`, `checks` kits, verdicts, messages, points, criteria, `samples`, import check, reading the calculator's lines | The table of cases below passes |
| **6. Beside** | Shelf, two objects, divider, links across, three zoom levels | Task 3 of story 2.1 works on a phone |
| **7. Tasks, questions, help, whole methods** | Section 9: tree, kinds of tasks, Check, questions as a gate, all combinations of 9.3, help in steps, `alone`, `requires`, `lab` kits with `use` and `params` | Story 2.2 works to the end, with the last task on an empty bench; story 2.4 works: two laboratories from one method |
| **8. Program** | Section 8.1 | Story 2.3 |
| **9. The world** | Laboratory in its building, stages 0 to 10 of C.8; words and concept corrected; tower and its questions; path; story and lesson with the walking person; review; contest and class on the same stage; detours; the veil at loading removed | **The story in C.6 can be played from the beginning to the end** in a small test world, recorded as a row of pictures; the camera stands after each return where it stood |
| **10. Guides** | `scene-module-format.md`, guide-kits (§6, §11, §12 and a new part on tools, toolbox, marks, checks, program and lab kits), guide-workspaces, guide-world-map (entering, the stages of a laboratory, no fortresses any more), guide-layers and guide-workspaces (9.3), the key `calculator` in the question format, `IMPLEMENTATION-LOG.md` (next free number). For authors: how to write good constraints, with one right, one nearly right and one wrong example | Somebody who reads only the guide can write a method, use it twice, and needs no answer key |
| **11. Going through** | The whole ledger against the running app; all checks; the final report | Section 13 |

### Cases for the stage (as an automatic check)

| What happens | Expected |
| --- | --- |
| map → ruin → bench → Help to a tower → back → back | the bench as it was, tool in hand; then the map with the same camera |
| Back from every place, by ‹, Esc and the browser | one step outwards, never two, never out of the world except from the map |
| a place opened by its address | full screen at once; ‹ leads to where it lies in the world |
| a place in a container of 320 × 420 inside a page | fills it, nothing cut off; *Enter* makes it full screen, back shrinks it |
| any moment, also during a transition | exactly one stage; never an empty screen, never a page "finished" |
| reduced motion / motion off | soft change / none; everything reachable |
| a story is running and the bench is entered from it | the story waits; after leaving it goes on at the same place |
| the old address of an episode, a worksheet, a lesson | opens the same place in the stage |

### Cases for tasks and questions (as an automatic check)

| What happens | Expected |
| --- | --- |
| a laboratory question without a group | the import accepts it with a note; its answer counts in the laboratory only |
| a laboratory question in a group, never asked outside, answered right | the group and its tower have a new evidence; no review ever asks this question |
| a question of a tower used in a questionnaire task | asked as at the tower; counts there; not copied |
| a gate with `"pass": 3` of 4 | open after three right ones; the next task was visible before, with the reason |
| task B needs A; C is free | B locked with a reason, A and C open, the learner chooses |
| a done task no longer holds because one went on building | stays done; the last task looks at the whole |
| a kit of the world is changed so that one laboratory no longer works out | its trials and all `solved` of this world run; that laboratory is named before the change is taken over |
| an import says `take: "electronics"`; the world does not have it / already has it | a copy with `basedOn` lies in the world / nothing is doubled |
| the original in the app is changed | no laboratory changes; the app says that there is a newer one |
| a laboratory tries to change an equation of a kit | refused with a sentence; `limit` is allowed |
| 0, 1, half, all but one, all tasks done | stage 0, at least 1, 5, at most 9, 10; after reload the same |
| two laboratories of different subjects with the same share | exactly the same picture |

### Cases for the calculator (as an automatic check of `calcModel`)

| What happens | Expected |
| --- | --- |
| `2 × π × 70`, ① × 200, ② ÷ 100, then 70 becomes 35 | 439.82 · 87 964.6 · 879.65 become 219.91 · 43 982.3 · 439.82 |
| a result is dropped between two signs | inserted, linked |
| a result is dropped onto a number, or onto another result | replaces it, linked |
| ① should take the result of ③, and ③ depends on ① | refused with a sentence, nothing changes |
| line ① is deleted while ② uses it | ② keeps the value as a plain number |
| ① becomes a division by zero | the error stands at ①, ② and ③ wait, no `NaN`; after correcting ① all are right again |
| the answer field holds ③, then ① is corrected before checking / after checking | follows / stays |
| `0,1 + 0,2`; `1,5 × 2` in Polish and `1.5 × 2` in English | 0,3; 3 |
| sin 30 in degrees, log 1000, √2 squared | 0.5; 3; 2 |
| page reloaded, other device with the same account | the lines are there, still linked |
| nothing written: number question / gap with a number / text question / choice | button / button / no button / no button |
| `false` on a number question; `true` on a choice question | no button; button |
| `"basic"` on the question, `"school"` on the laboratory | the few keys: the nearest wins |
| `false` on the laboratory, nothing on its number question | no button: what is written goes before the rule |

### Cases for the constraints (as an automatic check, with a small neutral text)

| The learner marks | Expected |
| --- | --- |
| exactly the place | right |
| the place and the full stop, or without it | right |
| one or two words more at the edge | right |
| one word less at the edge of a place of five words | right |
| half of the place | close |
| the whole verse although three words are meant | close, "which words exactly?" |
| all places, group named differently | right |
| all places plus one the author did not mention | right, the extra one "not judged" |
| all places plus one from `not` | close, with the reason |
| two groups that together are one target | not wrong; a kind remark |
| nothing | not yet |
| everything except the bonus | full score, no reproach |
| Check twice without a change | the same message, not a more concrete one |
| a change after a ✓ | the line goes grey |

### Proof that nothing is hard-coded

Put three objects on the same frame: a short text, the blinker, a program. Search the bench code for the words verse, resistor, Luke, `kind === 'text'`, `electronics`, and for the words and ids of the original categories and tools ("Grupuj", "Obok", `give`, `ohm`): no hits outside the JSON. Only the names of the basic steps (4.3) stand in the code. Then take a laboratory nobody thought of while building, for example two paragraphs of a constitution to compare, and write it with JSON only. If it needs one line of code, principles 1 and 2 are broken.

Five tests make it hard to cheat, put them into `app-bench-check`:

1. **Foreign toolbox:** an import with three categories called "Look", "Cut", "Sew" and other icons runs, on a text and on a circuit.
2. **Foreign tools:** an import brings two tools the app has never seen: "mark an animal, choose small or large, write a reason" for a text, and "next higher standard value" for a resistor. Both run, are offered on the right things, ask their choices, can be undone in one step.
3. **World:** a laboratory runs only with the templates of its world. In the test the originals of the app are taken away after the import: nothing changes. With copies under other names it behaves the same.
4. **Reuse:** one `lab` kit, two worksheets with different texts; a change of the kit reaches both, and progress stays.
5. **Defaults:** each default number is set differently once by the kit of the world, a laboratory and a task, and the nearest wins.

Checks to run: `npx tsc -p . --noEmit`, `npm run app:i18n`, `npm run app:style`, `npm run app:check`; from `scripts/` the `app-text-lab`, `app-lab-kit`, `app-scene*`, `app-worksheet` and `app-workspace-*` checks and `fullpage-drive.mjs`. Add `app-bench-check` (frame, hand, tray, groups, the five tests), `app-calculator-check`, `app-goal-verdict-check`, `app-world-stage-check` (the tables above), the check for the tour (part A) and `app-bench-ledger-check` (part B). The map has its own checks (`app-wm-*`, `app-world-play-check`, `app-mapmode-check`); they must stay green.

### Not part of this

New subjects, new simulation physics, a visual editor for templates (JSON first), calculating with units, a calculator that solves equations or draws graphs, chemistry laboratories rewritten, sharing of benches (stays as it is), the inside of worksheets without a bench, any import into a knowledge base. A new look of the map (except the laboratories, C.8), a new content of the tutorial, or a change of the concept of towers, stories and measuring. If something in the way is broken, repair what you need and write it into the report; do not do it silently.

There is a clickable design of this frame (Polish, six phone and two desktop screens; it is older than sections 4 and 10): <https://claude.ai/artifact/A9fzWbjVp7wLhtZSdgbAAe>, page "Stół roboczy". You will probably not be able to open it; this text is complete without it. Where they differ, this text counts.

---

## 13. What you hand over

### The final report

You have answered the seven questions of understanding; do not answer them again. At the end write to me **in German, in simple words**, in this order:

1. The picture of the eleven stages on the map (C.8), so that I can judge them, and a word on how the approach looks. This is a proposal; I will say what I want different.
2. **What is not done or only partly done**, with its number and the reason. If that is nothing, say so, and only if the ledger proves it.
3. What I can try now, in five steps, beginning with the story in C.6.
4. What you decided differently from this file, one sentence each.
5. What you noticed and did not touch.

Never write that something works if you have not seen it work in the running app.

### The ledger: every requirement

Copy all rows. A row is `done` only with a proof.

**M · Tutorial of the map**
- M1 The tour never opens by itself
- M2 It is always reachable in the house
- M3 A new person, with a new link or without one, sees an arrow to the house at the first opening
- M4 Whoever has left anything in this world sees no arrow
- M5 The question at loading (`WorldInvite`) is gone; the map opens full screen at its own address

**L · Laboratory on the map**
- L1 No fortress, no seals, no defenders, in picture and words, in three languages, in guides and checks
- L2 All laboratories look exactly the same; nothing of their content is shown on the map
- L3 Stages 0 to 10 as in C.8, by the share of finished tasks; the first task reaches stage 1 at least
- L4 Stage 10 only when everything is done; several stages are built one after the other
- L5 What has been built never decays
- L6 Going in: calm approach, then the bench; one setting reduces it to a soft change
- L7 The logic gives only a number; the look can be exchanged
- L8 Flat map and weak graphics: symbol with three states; drawing stays cheap
- L9 Paths from the towers it needs; going in always possible
- L10 Stored data stays readable, the rank counts as before, the concept is amended
- L11 A picture of all eleven stages, near and far, stands first in the report

**W · World**
- W1 One stage: one full screen, one header, one Back; the old layers go into it
- W2 Contract of a place (C.4); every place fills its container and never asks for `window`
- W3 Laboratory: entered through its building on the map, down to the bench, and out again
- W4 Tower: its questions are full screen, at the tower, one after another in place
- W5 Path: played on its road, ends at its tower
- W6 Story: begins with the person on the map; scenes at the towers; travels with her
- W7 Lesson: the same as a story, with the teacher
- W8 Review: tower by tower; colour comes back
- W9 Contest and class on the same stage, without flights
- W10 A laboratory question anywhere is the bench itself, full screen, without a card in between
- W11 Going in grows from the touched thing; going out returns to it
- W12 The map keeps camera and state while one is inside
- W13 No empty screen, no spinner page, no "finished" page
- W14 Detour from bench, story and question to a tower and back, everything as it was
- W15 Calculator, notebook, sound and progress go along, always in the same place
- W16 Back goes one step outwards in the world
- W17 Old addresses, tabs, "Wybór nauki", page modules lead into the same stage
- W18 In a page module: live or a calm picture with *Enter*
- W19 Motion short, can be skipped, respects the setting
- W20 The story in C.6 can be played completely

**F · Frame of the bench**
- F1 One bench stands, the tasks are laid on it; a change of task changes nothing
- F2 Nothing at the side, on no size
- F3 Object at least 85 % of the height with the tray closed
- F4 Object header, task line, toolbox; phone on its side in one row
- F5 The six tabs have their new places (section 5)
- F6 Questions of a task answered in the panel, the object visible above
- F7 The keyboard does not cover the field or hide the object completely

- F8 Tasks, toolbox and properties unfold from below, one at a time
- F9 Nothing changes its place by itself

**K · Templates**
- K1 Kits `tools`, `toolbox`, `marks`, `checks`, `lab`, `program`, and key sets, read from the import
- K2 A tool is described: `on`, `with`, `when`, `why`, `ask`, `do`, `keep`, `say`
- K3 Only the basic steps are code (4.3)
- K4 `options` on marks, links and parts
- K5 `use`, `params`, `extend`, `version`, `basedOn`; inside the world named, not copied
- K6 Nearest wins: kit of the world → laboratory → worksheet → task
- K7 Originals without privilege; a copy under another name behaves the same
- K8 No kit says anything about rows, positions or screen sizes
- K9 `TEXT_RULES` as expressions, old names as presets
- K10 The import check: names, circles, five categories, three levels, steps, choices; tries the tools in the browser
- K11 The five tests in section 12
- K12 A whole method used twice with different material
- K13 Templates live in the world, once per world; no new laboratory reads the JSON in the code
- K14 A kit carries its trials; they run when it is brought in or changed
- K15 A change of a kit replays the laboratories of the world that use it, before it is taken over
- K16 A laboratory can only narrow a kit, never change how it works
- K17 The import takes originals into the world (`take`), nothing doubled; a newer original is only reported

**T · Toolbox**
- T1 Up to five categories, always in the same place, icon and word
- T2 Tray: low stays, high closes after taking; at most 40 %
- T3 Groups of tools as a third level inside the same tray, with ‹
- T4 Each category remembers its last tool; "recently used"
- T5 Back to the previous tool with one tap
- T6 The tool in hand is visible in two places
- T7 Tool first and thing first, both
- T8 Options of the touched thing (give to someone else, change the ohms, …)
- T9 Tools that cannot be used stay visible and say why
- T10 Undo and redo for everything; one tool = one step
- T11 A tap for every drag, a key for every tap; 44 px; screen reader; words fit on 360 px in three languages
- T12 A large toolbox can grow with the tasks (`from`) and has a search

**G · Text and groups**
- G1 Tap a word, tap a verse number, drag sideways marks, up and down scrolls, two fingers zoom
- G2 Handles; no long press as the only way
- G3 Overlapping groups
- G4 The learner makes, names, colours, renames, removes groups
- G5 Groups across several objects, and on parts and lines
- G6 Only this one
- G7 Find, with places one can jump to
- G8 Links and notes

**V · Constraints**
- V1 Places with `also`, `not`, `fit`, `slack`, `whole`; punctuation never counts
- V2 Verdicts right, close, wrong, not yet, not judged
- V3 Groups matched by content, not by name
- V4 `must`, `should`, `bonus`, `never`, points; bonus never in the denominator
- V5 `live` for what is measured, Check for judgements
- V6 One message at a time; help grows only after a change; the state goes grey after a change
- V7 Never the words of the solution before the end
- V8 Good sentences without any `say`, in three languages
- V9 Points reach the criteria
- V10 `samples`; `checks` kits
- V11 All cases of the table in section 12

**S · Several objects, tasks, help**
- S1 Shelf; second object below on a phone, beside on a wide screen; divider
- S2 Each scrolls and zooms by itself; a link number brings the other one along
- S3 Three zoom levels
- S4 Task list over the bench, as list and as tree: done, open, locked with a reason
- S5 A task can be unfolded: what to do, what is fulfilled, what is missing
- S6 Check for a task; what is measured ticks itself; done stays done
- S7 Kinds: work, questions, write, and mixed
- S8 Questions of towers and groups used again in a task, also as a gate with `pass`
- S9 All four combinations of 9.3 can be imported
- S10 A right answer in the laboratory counts for group and tower
- S11 A question answered on the bench can be asked outside a laboratory
- S12 Help in four steps, also as a detour into the world
- S13 The last task alone on an empty bench (`alone`)
- S14 One laboratory can require another (`requires`), as a recommendation
- S15 All cases of the table in section 12

**R · Calculator**
- R1 In the whole app at every place where a number is entered; the rule and the key `calculator`
- R2 Every calculation stays as a line
- R3 Drag and tap results into lines, answers, gaps, notebook, parts; numbers from there into the calculator
- R4 Linked results; correcting an early line corrects all later ones, the old value visible for a moment
- R5 Dropped onto a value it replaces it
- R6 Errors in words; no circles
- R7 The answer follows until it is checked
- R8 Key sets and constants as data; the check warns when keys are missing
- R9 Own keys, real keyboard, folding away, open across questions
- R10 Kept with the learner; the way stands beside the solution
- R11 Constraints can read the lines; consequential errors recognised, or a reason why not
- R12 All cases of the table in section 12

**P · Program**
- P1 Program as an object with lines from a kit
- P2 Controls things in a scene, in its time, with a limit
- P3 Checked by the goal language; ticks itself
- P4 Usable by tapping on a phone
- P5 Python questions on the bench

**Z · Around it**
- Z1 Old laboratories, kits and stored benches work, nothing a learner built is lost
- Z2 All words in three languages
- Z3 Style counts not raised
- Z4 New checks: bench, calculator, verdicts, tasks and questions, stage, tour and arrow, laboratory on the map, ledger
- Z5 Guides and log written
- Z6 The whole ledger gone through against the running app
