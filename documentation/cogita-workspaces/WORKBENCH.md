# The workbench: one bench per worksheet, a toolbox from kits, a calculator (design note, 2026-12-22)

The owner's brief: `laboratory-workbench-prompt-v2.md`, read against commit `af4dd6d`. This note says how the code is cut.
It does not repeat the brief. Status: **accepted by the owner** with the order `WORKBENCH-ORDER.md` (part D), and brought into
line with its parts C and D: the bench is a place on the one stage, templates live in the world, a lab question anywhere is the
bench. What is built is tracked in `WORKBENCH-STATUS.md`; where the code went differently, `DECISIONS.md` (`WB-…`) says why.

## 1. What the code has today, and what that means for the cut

Checked against `af4dd6d`; the brief is right on every point checked. Five facts shape the design:

- **The bench belongs to the question.** `InteractiveAnswer.tsx` wraps any lab card in a `SceneBench`; in a worksheet,
  `TaskRun.tsx` mounts a `LabBench` **per task**. The learner's state is a `WorldShot` per learner + worksheet + bench name,
  and only a scene with the same `sign` takes it over (`benchOf`): same `world.bench` name, or the same things as written.
- **Tools are code; only scene `actions` are data.** `ThumbBar` (undo, redo, move/connect, run, pace, fit, click, check),
  `SceneTools` (box, time), `SceneInspector` (readouts, `can.edit` values, turn, box, renew, remove, the kit's actions,
  "show on graph") and the hand of `TextLab` (one category or one link kind) are all components. `actions.ts` already is
  the right form (`on`, `with`, `when`, `ask`, `set`, `move`, `do`, `say`): the `tools` kit grows out of it.
- **The text model has one category per piece and no overlaps.** `TextRun.clean` drops overlapping segments. Categories
  come only from the kit (`readTextKit`, max. 12), and `TEXT_RULES` is a closed list of three.
- **The goal language is the right base.** `goal.ts` lines, `GoalList` live, grading by a fresh run (`sceneTask.ts`),
  and `expr.ts` with its safe `compile`. Note: in `expr.ts` `%` is the remainder and `,` separates arguments.
- **Criteria do not see the bench.** `Condition` (`workspace.ts`) knows findings, ranges, keywords, items, questions,
  `assembled`, `before`, `any`. There is no calculator anywhere and no key for "worksheet A before B".

## 2. The cut

```
pages/motion/bench/                 knows no object, no subject, no tool
  benchKits.ts       reads kits of kind tools · toolbox · marks · checks · lab · program · calculator, and `options` on kinds; use/params,
                     extend, version/basedOn; nearest wins (shipped → kit → lab → worksheet → task); notes for the import check
  alphabet.ts        the ONLY list of steps: mark connect insert set move remove renew write find show open take run check calculate say
  toolRun.ts         runs a ToolSpec on a BenchObject: on/with → when/why → ask → do (one undo entry) → keep → say
  hand.ts            pure reducer: tool in hand, last tool per category, previous (⇄), Esc ladder, recently used
  verdict.ts         places with a margin, groups matched to targets, goal lines with levels/points/close, the Check message
  Workbench.tsx      the frame: header(s), 1–2 objects + divider, task line, toolbox, tray, options row, overlays
  Toolbox.tsx  Tray.tsx  AskRow.tsx (the ONE drawer of choices)  HandChip.tsx  TaskLine.tsx  TaskList.tsx  Shelf.tsx
  objects/sceneObject.ts             BenchObject over Program/World (LiveDrawing draws only its canvas on a bench)
  objects/textObject.ts              BenchObject over TextRun (TextLab draws only the text on a bench)
  objects/programObject.ts           the program as an object (§8.1 of the order), built without a further proposal
  kits/bench-base.json  bench-text.json  bench-scene.json  bench-program.json  checks-base.json  calc-keys.json
  bench.css                          --wk-* tokens only
cogita/calc/                         not tied to the bench
  calcModel.ts       tokens, links, order of computation, cycles refused, errors in words, read/write; pure
  calcRule.ts        which calculator a field gets (written down nearest wins, else "a number is asked for")
  Calculator.tsx     strip + keys;  calcHost.tsx  one provider + useCalcField(): the ONE link between a field and the strip
cogita/worksheet/run/WorksheetBench.tsx   one Workbench per worksheet, as a place of the stage (ui/stage); tasks, questions, Note, shelf, help
```

The interface is the one in §6.8 of the brief. Two additions: `BenchObject.snapshot()/load()` for the store, and
`BenchObject.env()` for constraints (the names and functions a goal line may use). **Templates live in the Cogita world,
once per world** (order §4.5): the shipped bench kits are originals the world `take`s (a copy it owns, narrowed, never widened);
they are not found by the `SHIPPED_KITS` lookup, and a laboratory without bench kits falls back to its scene's originals
(`WB-0-4`). Trials of a template replay when the kit changes. The proof (no `kind === 'text'`, no `give`/`ohm`/„Grupuj"
in `bench/`) is one of the five tests in `app-bench-check`.

**Old components.** `SceneBench.tsx` (wide, phone sheet, land), `ThumbBar.tsx`, `LabBench.tsx` (the step strip), the
bench part of `scene.css` (from line 225) and the portal places `left, inspect, steps, thumb, build` of
`benchContext.ts` are deleted. On a bench, the inspector becomes `options` plus a **Measure** group (readouts, "show on
graph"), and the box becomes the tray of **Parts**. Off a bench (slides, explanations, presentations), `SceneTools`,
`SceneInspector` and `ScenePanel` stay as they are.

**Old kits keep their behaviour without being rewritten.** `bench-scene.json` holds tools for `turn`, `remove`, `renew`,
`toBox` and one generic `value` tool (`set` with `ask` from the kind's `can.edit`). A kind without `options` gets them
from its `can`, and every scene `action` becomes a tool of the same name. `bench-text.json` does the same for colouring,
links, layers and structures.

## 3. One bench per worksheet

- New worksheet key `bench`: `{ "objects": [{ "id", "drawing" }], "toolbox", "marks", "checks", "calculator" }`. Tasks
  then carry goals only; a lab question may name `"object": "<object id>"` instead of its own drawing.
- **Old worksheets without `bench`:** the lab tasks whose scenes are the same bench (same `world.bench`, or the same
  `sign`) share one object, which is what `benchOf` already says. A task whose scene differs replaces the object when it
  is opened, as it does today. That is honest compatibility: the blinker keeps one bench per task until its author names
  the bench (one line per task, the guide already asks for it).
- The bench is a **place** of the one stage (order C.4): full screen, one header, one Back; it is entered from the laboratory's
  building on the map and left again to the map. The six tabs are hidden while it stands. Worksheets without any lab keep
  `WorkspaceShell` unchanged.
- A laboratory is a workbench with **several tasks** (order §9): a tree of tasks of the kinds work / questions / write, gates
  by `pass`, help steps, `alone`, `requires`; questions can be linked in every combination of §9.3.

## 4. State

- **The bench state, version 2** (`benchStore.tsx`, the same places: device at once, sealed with the progress, 60 kB):
  `{ v: 2, sign, at, objects: { <id>: shot }, groups: [{ id, name, color, letter, kind }], members: [{ group, object, at }], calc? }`.
  An old `{ sign, shot }` is read as one object. Nothing is migrated, and nothing the learner built is lost.
- **Groups belong to the bench, not to one object.** "Jesus" can have places in Luke and in Isaiah. A text draws the
  members whose object it is; a scene draws a ring and a letter on its parts.
- **Text:** `TextSeg.cat` becomes a group id. Author categories are read as prepared groups. `clean` allows overlap
  between *different* groups (a `marks` kit with `"overlap": false` keeps today's rule), and the same group overlapping
  itself merges. Links and structures keep pointing to segment ids. `TEXT_RULES` become expressions over a word and its
  links; today's three names stay as presets in `bench-text.json`.
- **View only, never stored:** the hand, open trays, zoom, the second object's divider. The last tool per category and
  "recently used" are kept per device.
- **Calculator lines:** one strip per worksheet (lab), else per session; kept like the bench (`calc:<scope>`), with an
  answer keeping the lines that led to it.

## 5. New keys

| Where | Key | Meaning |
| --- | --- | --- |
| kits | `"kind": "tools" / "toolbox" / "marks" / "checks" / "lab" / "calculator"` | brief §4.4; one document may hold several (`"kits": [...]` inside) |
| kinds of parts, link kinds, marks | `options` | names of tools offered on the touched thing |
| toolbox categories / groups | `from` | there while an open task stands at this task or after it (2026-12-26; before: appeared, then stayed) |
| a tool | `about` | one sentence: what it does and what it is for; standard tools have the app's own (`bench.about`) |
| worksheet | `bench`, `use` + `params`, `requires` | §3; a worksheet made from a `lab` kit; "finish A first" as an overridable recommendation |
| task | `lay`, `alone` | which objects lie on the bench; a task on an empty bench of its own (`fresh`; since 2026-12-26 with the same help as every task) |
| lab question | `object` (the bench's object instead of an own drawing), `targets` (`places`, `also`, `not`, `fit`, `slack`, `whole`), goal lines with `id, about, when, close, closePoints, level, points, live, say`, `samples`, `check: { use, params }` | brief §7; old `{when, label}` lines mean `must`, 1 point |
| question, lab, worksheet, base settings | `calculator` | `true` / `false` / a key set / `{ keys, also, constants }` |
| criteria | `{ "goal": "<question>", "line" \| "points" }` | bench points reach `weight`, `required`, `minimum`, `score` |

New expression functions on a bench: `groups()`, `members(g)`, `made(target)`, `found(target)`, `nearly(target)`,
`lines()` (the calculator's strip). Places are compared in words only, never in characters.

## 6. Decisions (accepted by the owner)

1. **Options of a thing keep the kit's order.** The brief says "ordered by use"; buttons that move under the finger
   break "the places never change". The first four stand, the rest go behind "More"; only the tray's "recently used"
   follows use.
2. **The server's import check stays static.** It checks names, circles, five categories, depth ≤ 3, steps the object
   can perform, `ask` sources and calculator keys. *Trying* every tool and replaying `samples` runs in the browser's import
   dialog, which shows the result, and in the node checks. Putting the whole scene engine into the Jint bundle would make
   every import check slow.
3. **Calculator syntax:** numbers are tokens, so a decimal comma never meets `expr.ts`. In German and Polish, function
   arguments are separated by `;`. `200 + 10 %` is read as `200 + 10 % · 200 = 220`, and the line shows the expanded
   form. Angles start in degrees and the display says "DEG".
4. **Groups are matched to targets by the best total overlap** (an exact assignment, ≤ 12 groups); a target whose places
   lie in two groups gets the kind remark.
5. **Landscape (844 × 390):** the task stands in one line (a tap opens the list), so header plus object keep ≥ 85 %.

## 7. Settled by the order

- **A lab question outside a worksheet** (a review, a story, a contest) **is** the bench: full screen at once, in the same
  stage, with one task, no card with a button in between. In a review it comes where the next question would come, in a story
  it is the scene, in a contest it is there from the first second. Only inside a small page module stands a calm picture of
  its real state with *Enter*.
- **No rounds.** The work goes in one go, package after package (order part B); the pictures are taken and looked at after
  every package and kept as proofs.
