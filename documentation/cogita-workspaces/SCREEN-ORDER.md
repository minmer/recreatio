# Rebuild the screen of the laboratory: everything one tap away, all tasks at once, tools anyone can use

(The owner's order of 2026-12-24, word for word. It replaced a first version given the same day — one circle, a bottom row of
categories — before anything of it was built.)

You are working in the repository `minmer/recreatio`. Build this completely, in one go, and check it in a real browser before you report.

This order was written against commit `a69ce24`. File names and line references are from that commit. If the code has moved on, trust the code and keep the intent.

**Reference:** `lab-pattern.html` (attached). It is a small clickable prototype with a text and a circuit. Open it in a browser at 390 × 844 and at 1280 × 800 and use it before you start. It shows the *behaviour* the owner accepted. Do not copy its code or its contents: its tasks, words and solutions are written into the page, and in the app nothing of that may be hard-coded. The narrow bar at its very top (Tekst, Obwód, Widok telefonu, Zasady) only switches the examples and is not part of the design. Where this order and the prototype differ, this order wins.

---

## 1. What is wrong today

The owner tried two real laboratories (a Bible text and a transistor blinker) and could not find his way around.

- Three rows stand above the work: the stage header (`wk-stage-head`, built in `ui/stage/stageStore.ts`), the object header (`bn-head` in `pages/motion/bench/ui/Workbench.tsx`) and often a note. Below it come the task line, the tray and the toolbox. The circuit got about a third of the height and was cut off exactly where he had to work.
- Two measuring panels covered the lower half of the object.
- With a single tool in the category, the tray still showed a search field, "recently used" and the same tool again.
- People do not see which tool they hold, how to choose one, or how to put it away.
- They cannot take apart what they connected.
- The task line names one "current" task, although several tasks can be worked on at the same time.

## 2. The rules (they decide whenever something below is unclear)

1. **The work comes first.** What one works on is always visible and gets the height. Nothing stands beside it, on no size.
2. **At the top there is only one circle.** No title, no task name, no header row.
3. **All open tasks count at the same time.** The learner never has to choose a task. There is no "current task".
4. **Everything is one tap away, always in the same place.** Tasks: the circle at the top left. Tools: the circle at the bottom right. Properties: a tap on the thing itself. No categories to go through, no chips to find, no second level.
5. **One message at a time,** in the message line, covering nothing. It says what to do now.
6. **One always knows where one is.** Hand, tool, chosen thing and tasks each look different, and each has one obvious way out in the same place (section 4).
7. **What can be connected can be disconnected.**
8. **Everything works by tapping.** Dragging is an extra.
9. **Phone and computer have the same structure.** A computer has more room and keyboard shortcuts.
10. **Nothing is hard-coded.** Tools, categories, words, limits and help come from kits and worksheets, as today. New behaviour that an author may want to change is a value in `defaults` of the kit `bench-base`.

Where these rules contradict `documentation/cogita-workspaces/WORKBENCH-ORDER.md` (§5, §6.1–§6.4, §9.1), these rules replace it. Everything else in that order stays valid. Record the change in `DECISIONS.md`.

## 3. The screen

```
phone and computer, same order

┌──────────────────────────────────────┐
│ (◔) tasks              T1 0.72 V ··· │  measurements, if any
│                                      │
│          the object                  │  everything that is left
│                                      │
│ (↶) undo                   tools (▣) │  circles, floating
├──────────────────────────────────────┤
│ State │ One sentence.     [ Action ] │  message line, the only row
└──────────────────────────────────────┘

toolbox open, or a thing chosen: ONE box, same place, same form

│          the object                  │
├──────────────────────────────────────┤
│  [Mark]  [Link]  [Find]  [Note]  …   │  the box, over the lower edge
├──────────────────────────────────────┤
│ State │ One sentence.      [ Close ] │
└──────────────────────────────────────┘
```

The state name at the left of the message line is explained in section 4.

- With nothing unfolded, the object gets **at least 90 % of the whole viewport height** at 390 × 844 and at 1280 × 800. The message line is the only row.
- The circle floats over the object at the top left, 56 px, inside the safe area. The object must not start underneath it: tell the object's `View` how much of its top left corner is taken, so that a text starts beside or below the circle and a scene is fitted around it. The same goes for the circles at the lower corners. While scrolling, content may pass under them, but everything can be scrolled clear of them.
- A phone on its side has the same order. If the height gets tight, the message line becomes one line of text.
- With the keyboard or the calculator open, today's rules stay (`objectMin`, `objectMinCalc`, `visualViewport`).

**Where the things from the removed rows go**

| Today | New place |
| --- | --- |
| Stage header: Back, name, full screen | Last rows of the task panel: "Leave the laboratory" and "Full screen". The device's Back and Esc work as today: first close what is open, then leave. Add a way for a `WorldPlace` to ask for a stage without a header row; only the bench uses it. Keep the name for screen readers (`wk-stage-name`). |
| Object name and shelf | "Materials" in the task panel (section 5). The toolbox category that opens the shelf keeps working. |
| Second object: its header with × | A small × in the corner of the second object. Its name goes into the accessible label. |
| Run / pause | Circle beside Undo at the bottom left, only if an object of this bench runs. |
| Undo | Circle at the bottom left, 48 px. It appears as soon as there is something to undo. |
| Redo | After an undo, the message line says so and offers "Redo" as its action. Ctrl+Y stays. |
| Zoom | Pinch, double tap, Ctrl + wheel, and a small zoom chip at the lower edge of the object (on a phone only while zoomed in). There must be a way without a gesture. |
| Task line: dots, "2 of 3 works", task text, Next | The circle and the task panel. "Next" disappears. |
| Task line: Help | The action of the message line in the state Hand. |
| Toolbox row and tray | The circle at the bottom right and the one box (section 7). |
| Properties chip and properties panel | A tap on the thing opens the box (section 7). |
| Task line: calculator | Icon in the message line, shown when at least one open task needs it. |

## 4. Where am I? Five states that cannot be confused

The bench is always in exactly one of these states. Derive it in one place from the controller (never from several flags that can contradict each other), write it on the root as `data-bn-mode`, and let all styles follow from it.

| State | What it looks like | Message line | Way out |
| --- | --- | --- | --- |
| **Hand** (`hand`) | Calm. No frame. The tool circle is only outlined. | "Hand", a calm sentence, and "Help" as a quiet action | none needed |
| **Toolbox open** (`box`) | The box with all tools rises. The object above it becomes pale. | Coloured like the box. "Tools", "Choose a tool." | "Close" |
| **Tool held** (`tool`) | Clear frame in the accent colour around the object. The tool circle is filled and shows the icon of the tool. Another cursor on a computer. | Tinted. Icon and name of the tool, what to tap next | "Put away" |
| **Thing chosen** (`pick`) | The chosen thing has a strong outline, everything else becomes pale. The box shows its properties, on a dark ground. | Dark. "Chosen", the name of the thing, what can be done | "Close" |
| **Tasks** (`tasks`) | Clearly another room: a different ground colour over the whole bench, the big title "Tasks", and no tools and no message line at all. | not shown | one big button "Back to the bench", where the message line was |

- The left end of the message line always shows the state as icon **and** word. Colour alone never carries the meaning.
- The way out is always at the lower edge in the same place. Esc does the same.
- Opening the tasks puts the tool away and ends a choice. Coming back always leads to the state Hand, unless one comes back through "Show on the bench".
- Choosing a thing while a tool is held (a link, a wire) keeps the tool. Closing the choice leads back to that tool.
- Other things that unfold (an asked value, a question, help, materials) belong to one of these states, use its colours and appear in the one box. They do not invent another look.
- Light and dark, and for colour-blind people: check that the five states differ in shape and words, not only in colour.

## 5. The circle and the task panel

**The circle** is a ring with one segment per task and a checklist icon inside. Green: done. Accent colour: can be done now. Grey: still locked. No text beside it. Label and tooltip say "Tasks, 2 of 6 done". When a task becomes done, its segment turns green with a short pulse (respect reduced motion).

**A tap opens the task panel.** It covers everything else (state `tasks`). The circle stays in its place and becomes ×. The circle, "Back to the bench", Esc and the device's Back all close it.

The panel has three views, in this order: **List · Tree · Materials**.

- **List.** First only the titles, each with its state: done, can be done now, started ("1 of 2"), or locked. Several tasks can stand at "can be done now".
- **A tap on a title unfolds it** in place: what is to be done, the goal lines with their state, what comes before, what comes after, and for a done task its result. One unfolded task at a time. Buttons, only where they apply:
  - "Show on the bench": closes the panel, lays the task's objects (`lay`), takes the fitting tool and pulses the next place once
  - "Check": see section 6
  - "Answer the question": opens the task's question
  - "Start on an empty bench": see section 6
- **Tree.** The same tasks as nodes with lines from what is needed to what it opens. A node with two prerequisites shows both lines. Today `taskTree()` only knows the last one, so this needs a real layered layout. A tap on a node unfolds the same details below the tree.
- **Materials.** Brief, resources, methods, notebook and deliverable, that is, everything one may want to look up.

At the very first opening of a laboratory the panel is open, with the brief on top. After that it opens only when asked. A direct link to a task (`arkusze/<id>/zadania/<task>`) opens the panel with that task unfolded. A laboratory question outside a worksheet (`cogita/LabQuestionBench.tsx`) uses the same screen with one task.

## 6. All open tasks at once

Remove the idea of a current task from `WorksheetBench.tsx`, `taskModel.ts`, `TaskLine.tsx`, `TaskList.tsx`, `benchSheet.ts` (`firstTask`, `nextOpen`) and from what `useBench` receives. Do not just hide it.

- **Judging.** After every change (keep the short delay and the interval while something runs) judge the parts of **every open task**, not only one. A task becomes done as soon as everything in it holds. Done stays done. When a task becomes done, the tasks it opens are judged at once too.
- **Without pressing Check.** Today only tasks whose lines are all measured finish by themselves (`doneWithoutCheck`). Extend this to every task the bench can judge completely, marks and links in texts included. Tasks with an open question, a text to write or code still wait for the learner.
- **Never comment on mistakes unasked.** The app announces only that something is done. Wrong or missing parts are named after "Check" or "Help". The exception is what a scene itself reports, such as a short circuit. (The prototype is more talkative here. Do not copy that.)
- **Check** belongs to an unfolded task. It closes the panel and says one sentence.
- **Tasks must not disturb each other.** Marks, groups and links made for one task may not make another one fail. If a goal line counts groups or links, leave out those that match targets of other tasks of the same worksheet. Test this with a line like "there are exactly two groups" while a third group exists for another task.
- **Evidence.** What is recorded for questions, groups and towers stays as strict as now: a right answer counts once, a wrong one only after Check, once per changed bench.
- **`fresh` and `alone` tasks** no longer empty the shared bench. They start with "Start on an empty bench" and get a bench of their own, stored separately. The shared bench stays untouched. While one is on it, only this task is judged, and the panel offers "Back to the shared bench". Help for `alone` stays limited to its first step.
- **`from`** (a tool that appears later) counts from the furthest task that is open or done.
- **The calculator** offers the keys needed by all open tasks together.
- **Help** chooses the task by itself: the one touched last, else one already started, else the first open one.
- Judging all tasks must stay smooth on a phone. Judge again only what a change can affect, and measure it.

## 7. One tap to the tools, one tap to the properties

**One box for both.** Toolbox and properties are the same component in the same place: it rises from the lower edge, directly above the message line, over at most 45 % of the height. It lies over the object, so the object does not change its size. If it would cover the chosen thing, the object scrolls or moves up just far enough. Tiles with icon and word, at least 72 px high. Only one box is open at a time.

**The toolbox: one tap shows everything.**

- The circle at the bottom right (64 px, in reach of the thumb) opens the box with **all** tools of this bench at once. The categories of the toolbox kit stay in the kits, but on the screen they are only small headings between the tiles. There is no tray per category and no level below. Tools that a kit puts into a sub-group stand directly under its heading.
- One tap on a tile takes the tool, and the box closes. Two taps from anywhere to any tool.
- **If the bench has only one usable tool, the circle shows that tool and takes it at once.** One tap.
- Groups made by the learner and link kinds are tiles too, with their colour and letter. "New group" is the last tile under its heading.
- The tiles keep the order of the kit and never move. A tool that cannot be used now stays visible, pale, and says why in the message line when tapped.
- A search field appears only with more than `searchFrom` tools. "Recently used" disappears, because everything is visible.
- Computer: keys 1–9 take the first nine tools directly, `/` opens the box with the search. Hovering over a tile shows nothing new.
- Starting state is the Hand: nothing held, a tap chooses a thing. The Hand is a state, not a tool in the box.
- **While held:** state `tool` of section 4. A tap on the filled circle opens the box to change the tool, or puts the tool away if there is only one. The floating hand chip (`HandChip.tsx`) disappears.
- **Putting away:** the big action "Put away" in the message line or Esc. When a task becomes done, the tool goes away by itself (`defaults.dropWhenDone`, true). Otherwise it stays, so that several things can be done in a row.

**The properties: one tap on the thing.**

- A tap on a thing with the Hand opens the box at once with **everything** about it: its values, readable and changeable, and its options (`options`, the kind's `can`). No chip in the corner, no "More", nothing to unfold.
- The message line names the thing and its main value ("Resistor 470 Ω").
- Few possible values are tiles, with the present one filled. A free number is a field with steps and the calculator, in the same box.
- **Changing a value takes one tap and leaves the box open,** so that one can try the next value and see the effect on the object. An action (Mark, Link to …, Disconnect, Remove) closes the box. When a task becomes done, the box closes, so that the message is seen.
- A tap on another thing changes the box to that thing at once. A tap on empty ground closes it.
- "Link to …" from the properties takes the link tool with this thing as the first one.

**Both ways work:** first the tool, then the thing; or first the thing, then what to do with it.

- **Two taps connect:** first thing, second thing. After the first tap it stays marked and the message line says "… tap the second one".

## 8. Connections: clear to see, easy to undo

- **A tap on a link or a wire selects it,** whatever tool is held, unless that tool itself works on links. The line becomes thicker, and the box offers "Disconnect". Hit area at least 24 px wide. Delete works on the keyboard. Use the existing `remove` step and one entry of undo. Respect what the author locked (`canRemove`).
- If a word or a point has several connections, each can be removed on its own.
- **Links in a text** are drawn today as numbers (`tx-num` in `TextView.tsx`). Draw them as lines from word to word. They run only between the lines of text and along the margin, never across words. If a bench has a link tool, the text has enough line spacing from the beginning, so nothing jumps. Several links at one word start side by side. If the other end lies in another object, or there are too many lines to read, keep the number; tapping it still leads to the other end.
- **Wires in a scene** made by the learner go around parts, never behind them. Look at how the scene kits route them today and fix it there, not in the bench.
- Marks and links of done tasks become pale, so that the open work stands out.

## 9. Messages and measurements

- The message line is the only place for messages. Bring everything together there: the toast (`bn-say`), notes of a scene, "waiting for the second", the result of Check, and "done". Order of importance: danger from the scene, then what the tool needs now, then what was just done, then help, then a calm default sentence. At most one action.
- The result of Check is **one sentence that names the next missing thing**, for example "Still missing: Levite – Samaritan." Not a list of verdicts and never "I cannot judge this". The full list of goal lines is in the unfolded task.
- When a task is done: "Done. …" with the action "Tasks".
- **Measurements** are one narrow line at the top right: at most three values. A tap opens table and diagram in the one box. No measuring panel lies over the object by itself.

## 10. Errors to fix on the way

The first four were read in the code. The others were seen while testing: reproduce them first.

1. `benchKitsOfWorld` in `bench/worldKits.ts`: a laboratory that names no kits gets every toolbox document of the world, and the first one wins. Old laboratories lost their tools this way. Choose by the kind of objects on the bench, else use the app's originals.
2. Linking two words that are both unmarked fails. `connect` in `text/textBench.ts` makes two pieces, but `settle()` in `textRun.ts` calls `tidy()`, which drops the first bare piece when the second is made. Make both and the link in one step.
3. Several objects on one bench: `measuredBy` in `bench/verdict.ts` uses the first object that can compile a line, and `benchWorld` in `useBench.ts` keeps only the first object's functions. Live lines about the second text or scene never tick, and links across two objects cannot be judged.
4. `ownPart` in `worksheet/bench/sheetCheck.ts` reads a task's own `targets` with `asList`. Written as an object, as the guide says, they are lost.
5. `{{finding:…}}` appears as raw code in the task text. Text items in a task's `content` are not shown with the question on the bench.
6. In a task with work **and** a question, the question is not offered once the work is right.
7. On a phone, the sticky "Next question" covers answers, the input and the calculator button.
8. The text of a primary button is unreadable on hover (white on beige).
9. A tool taken while something is selected needs one extra tap.

## 11. What must not break

- All existing laboratories, kits and stored benches open as before, without a new import. Nothing a learner built or finished is lost.
- Task order, `needs`, `pass` and findings mean the same as today. Only the display and the judging of open tasks change.
- The laboratory on the map (the ruin in ten stages) grows as before.
- The calculator, the tutorial with the arrow, detours to a tower and back, and worksheets without a bench work as before.
- Keyboard and screen reader: every action reachable, visible focus, the message line is a live region, targets at least 44 px.

## 12. How to work

- Read first: `CLAUDE.md`, `documentation/ARCHITECTURE.md`, `documentation/LOCALIZATION.md`, and in `documentation/cogita-workspaces/`: `AGENT-RULES.md`, `WORKBENCH.md`, `WORKBENCH-ORDER.md`.
- All visible words through `t()` in English, German and Polish. Simple words: a learner of twelve must understand them.
- Use only the `--wk-*` tokens. Light and dark.
- Do not commit, push or deploy. Do not touch `docs/`. Never write to the production database.
- Update the guides `templates/cogita/warsztaty-AI.md` and `zestawy-AI.md` where they describe the task line, the current task, Check, `fresh`, `alone`, the tray or the properties. Then regenerate the import formats in the order given in `AGENT-RULES.md`.
- Several existing checks describe the old screen (`app-bench-frame-check`, `app-bench-tasks-check`, `app-worksheet-check`, `app-world-stage-check`, `app-bench-ledger-check`). Change what they expect where this order changes it, and say so for each. Do not delete a check to make it pass.

**Prove it in a real browser,** in Polish and German, at 360 × 740, 390 × 844, 844 × 390 and 1280 × 800, with small neutral fixtures and with the existing sample laboratories:

1. Nothing unfolded: the object has at least 90 % of the height, and nothing but the circles lies on it.
2. Start task A, then task B, finish B, then A, without opening the panel once. Both are recorded, and both segments turn green.
3. One action completes a task that opens another one which already holds: both are done.
4. Go through all five states of section 4 and back. Put a tool away with the button, with Esc and by finishing a task. Then show yourself only the pictures: can you name the state of each one within a second?
5. Connect two things, disconnect them, undo, redo. In a text and in a circuit. Also with another tool in the hand.
6. One usable tool: the circle takes it with one tap. A toolbox with 25 tools: all of them in one box, every one reachable with two taps (plus scrolling on a phone). A value of a part changed three times in a row with three taps.
7. List, unfold, tree, unfold, materials, close: same results on phone and computer.
8. An `alone` task starts on an empty bench. Afterwards the shared bench is exactly as it was.
9. A bench stored by the version before this change opens with everything in it.
10. Take pictures of each step, all five states included, **look at them yourself**, and fix what is unclear or covered before you report.

At the end run `npx tsc -p . --noEmit`, `npm run app:i18n` and all bench, worksheet, stage and calculator checks.

**Report** in German, short: what changed, what you decided yourself and why, which checks you changed, what is not done, and where the pictures are.
