# Ledger of WORKBENCH-ORDER.md

The memory of this work. Every requirement of section 13 of `WORKBENCH-ORDER.md`, word for word. State: `open` · `partly` · `done`;
`done` only with a proof (a check with its number, or a picture). Read the order and this ledger first when continuing; go on at the first
open row. Checked by `frontend/scripts/app-bench-ledger-check.mjs`.


## M · Tutorial of the map

| No. | Requirement | State | Where | Proof | Note |
| --- | --- | --- | --- | --- | --- |
| M1 | The tour never opens by itself | done | regions/MapView.tsx (no self-start effect) | app-wm-tour-arrow-check 21/0 | the tour starts only from the Start panel or the arrow |
| M2 | It is always reachable in the house | done | regions/MapView.tsx houseButtons() | app-wm-tour-arrow-check 21/0 | tour button in the house for everybody, also without learning |
| M3 | A new person, with a new link or without one, sees an arrow to the house at the first opening | done | regions/tourArrow.ts, regions/HouseArrow.tsx, WorldLandscape.tsx | app-wm-tour-arrow-check 21/0 | gone at first touch of the house or when something begins; per world on the device |
| M4 | Whoever has left anything in this world sees no arrow | done | regions/tourArrow.ts leftSomething | app-wm-tour-arrow-check 21/0 | answers, runs, positions, values; waits while the learner loads |
| M5 | The question at loading (`WorldInvite`) is gone; the map opens full screen at its own address | open | | | |

## L · Laboratory on the map

| No. | Requirement | State | Where | Proof | Note |
| --- | --- | --- | --- | --- | --- |
| L1 | No fortress, no seals, no defenders, in picture and words, in three languages, in guides and checks | partly | locales worldChecks/cogitaRegions/cogitaMap3d/cogitaDataFormat (en/de/pl), map3d/gl/models/ruin.ts (fortress.ts deleted), templates/cogita guides | app-wm-lab-stage-check 39/0 (locale scan: 0 words); `pictures/RUIN/stages-near.png` | no word left in locales and guides, no fortress drawn; left: dead label code in Map3D.tsx, defenders still computed in rgDraw/rgView, title of app-world-model-check; code names fortressOf/VIA.fortress kept for stored data (WB-RUIN-2) |
| L2 | All laboratories look exactly the same; nothing of their content is shown on the map | done | map3d/gl/models/ruin.ts, m3FromRegions.ts | app-wm-lab-stage-check 39/0 (two labs of different subjects, same picture at 0/4/10) | one house everywhere, scaled only by labSize, faces south |
| L3 | Stages 0 to 10 as in C.8, by the share of finished tasks; the first task reaches stage 1 at least | done | worldmap/model/labStage.ts | app-wm-lab-stage-check 39/0 (sections 1-2) | weighted tenths rounded down; first finished task at least 1; zero weights count tasks |
| L4 | Stage 10 only when everything is done; several stages are built one after the other | done | model/labStage.ts, map3d/m3Anim.ts | app-wm-lab-stage-check 39/0 | 10 only when all done; 750 ms per stage, at most 4.5 s, reduced motion jumps |
| L5 | What has been built never decays | partly | model/labStage.ts (max of kept and computed, value ~labstage.<lab>) | app-wm-lab-stage-check 39/0 (section 3) | never decays in the model; left: learn.ts keepModelValues must keep ~labstage. or the server copy drops it |
| L6 | Going in: calm approach, then the bench; one setting reduces it to a soft change | open | | | |
| L7 | The logic gives only a number; the look can be exchanged | done | model/labStage.ts (number) vs map3d/gl/models/ruin.ts (look) | app-wm-lab-stage-check 39/0 | the logic gives only a number |
| L8 | Flat map and weak graphics: symbol with three states; drawing stays cheap | done | worldmap/labMark.ts, WorldPillars.tsx, map3d/gl/models/ruin.ts | app-wm-lab-stage-check 39/0 (at most 4 meshes for 40 labs, none without labs); `pictures/RUIN/symbol-2d.png` | flat symbol in three states; real WebGL render: 67 calls without labs, 72 with 11 labs |
| L9 | Paths from the towers it needs; going in always possible | open | | | |
| L10 | Stored data stays readable, the rank counts as before, the concept is amended | done | model/evidence.ts (via fortress: read), model/ranks.ts unchanged, documentation/cogita-world-concept.md (amendment 2026-12-22) | app-world-model-check 135/0; app-wm-lab-stage-check 39/0 | noticed: the running map never passed labs to useWorldModel (also before), so Meister does not ask for labs there; see final report |
| L11 | A picture of all eleven stages, near and far, stands first in the report | done | documentation/cogita-workspaces/pictures/RUIN | `pictures/RUIN/stages-near.png`, `pictures/RUIN/stages-far.png`, `pictures/RUIN/stages-farther.png`, `pictures/RUIN/owner-sketch.png` | every neighbouring pair checked near and far; weakest from far: 9 and 10 |

## W · World

| No. | Requirement | State | Where | Proof | Note |
| --- | --- | --- | --- | --- | --- |
| W1 | One stage: one full screen, one header, one Back; the old layers go into it | open | | | |
| W2 | Contract of a place (C.4); every place fills its container and never asks for `window` | open | | | |
| W3 | Laboratory: entered through its building on the map, down to the bench, and out again | open | | | |
| W4 | Tower: its questions are full screen, at the tower, one after another in place | open | | | |
| W5 | Path: played on its road, ends at its tower | open | | | |
| W6 | Story: begins with the person on the map; scenes at the towers; travels with her | open | | | |
| W7 | Lesson: the same as a story, with the teacher | open | | | |
| W8 | Review: tower by tower; colour comes back | open | | | |
| W9 | Contest and class on the same stage, without flights | open | | | |
| W10 | A laboratory question anywhere is the bench itself, full screen, without a card in between | open | | | |
| W11 | Going in grows from the touched thing; going out returns to it | open | | | |
| W12 | The map keeps camera and state while one is inside | open | | | |
| W13 | No empty screen, no spinner page, no "finished" page | open | | | |
| W14 | Detour from bench, story and question to a tower and back, everything as it was | open | | | |
| W15 | Calculator, notebook, sound and progress go along, always in the same place | open | | | |
| W16 | Back goes one step outwards in the world | open | | | |
| W17 | Old addresses, tabs, "Wybór nauki", page modules lead into the same stage | open | | | |
| W18 | In a page module: live or a calm picture with *Enter* | open | | | |
| W19 | Motion short, can be skipped, respects the setting | open | | | |
| W20 | The story in C.6 can be played completely | open | | | |

## F · Frame of the bench

| No. | Requirement | State | Where | Proof | Note |
| --- | --- | --- | --- | --- | --- |
| F1 | One bench stands, the tasks are laid on it; a change of task changes nothing | open | | | |
| F2 | Nothing at the side, on no size | open | | | |
| F3 | Object at least 85 % of the height with the tray closed | open | | | |
| F4 | Object header, task line, toolbox; phone on its side in one row | open | | | |
| F5 | The six tabs have their new places (section 5) | open | | | |
| F6 | Questions of a task answered in the panel, the object visible above | open | | | |
| F7 | The keyboard does not cover the field or hide the object completely | open | | | |
| F8 | Tasks, toolbox and properties unfold from below, one at a time | open | | | |
| F9 | Nothing changes its place by itself | open | | | |

## K · Templates

| No. | Requirement | State | Where | Proof | Note |
| --- | --- | --- | --- | --- | --- |
| K1 | Kits `tools`, `toolbox`, `marks`, `checks`, `lab`, `program`, and key sets, read from the import | open | | | |
| K2 | A tool is described: `on`, `with`, `when`, `why`, `ask`, `do`, `keep`, `say` | open | | | |
| K3 | Only the basic steps are code (4.3) | open | | | |
| K4 | `options` on marks, links and parts | open | | | |
| K5 | `use`, `params`, `extend`, `version`, `basedOn`; inside the world named, not copied | open | | | |
| K6 | Nearest wins: kit of the world → laboratory → worksheet → task | open | | | |
| K7 | Originals without privilege; a copy under another name behaves the same | open | | | |
| K8 | No kit says anything about rows, positions or screen sizes | open | | | |
| K9 | `TEXT_RULES` as expressions, old names as presets | open | | | |
| K10 | The import check: names, circles, five categories, three levels, steps, choices; tries the tools in the browser | open | | | |
| K11 | The five tests in section 12 | open | | | |
| K12 | A whole method used twice with different material | open | | | |
| K13 | Templates live in the world, once per world; no new laboratory reads the JSON in the code | open | | | |
| K14 | A kit carries its trials; they run when it is brought in or changed | open | | | |
| K15 | A change of a kit replays the laboratories of the world that use it, before it is taken over | open | | | |
| K16 | A laboratory can only narrow a kit, never change how it works | open | | | |
| K17 | The import takes originals into the world (`take`), nothing doubled; a newer original is only reported | open | | | |

## T · Toolbox

| No. | Requirement | State | Where | Proof | Note |
| --- | --- | --- | --- | --- | --- |
| T1 | Up to five categories, always in the same place, icon and word | open | | | |
| T2 | Tray: low stays, high closes after taking; at most 40 % | open | | | |
| T3 | Groups of tools as a third level inside the same tray, with ‹ | open | | | |
| T4 | Each category remembers its last tool; "recently used" | open | | | |
| T5 | Back to the previous tool with one tap | open | | | |
| T6 | The tool in hand is visible in two places | open | | | |
| T7 | Tool first and thing first, both | open | | | |
| T8 | Options of the touched thing (give to someone else, change the ohms, …) | open | | | |
| T9 | Tools that cannot be used stay visible and say why | open | | | |
| T10 | Undo and redo for everything; one tool = one step | open | | | |
| T11 | A tap for every drag, a key for every tap; 44 px; screen reader; words fit on 360 px in three languages | open | | | |
| T12 | A large toolbox can grow with the tasks (`from`) and has a search | open | | | |

## G · Text and groups

| No. | Requirement | State | Where | Proof | Note |
| --- | --- | --- | --- | --- | --- |
| G1 | Tap a word, tap a verse number, drag sideways marks, up and down scrolls, two fingers zoom | open | | | |
| G2 | Handles; no long press as the only way | open | | | |
| G3 | Overlapping groups | open | | | |
| G4 | The learner makes, names, colours, renames, removes groups | open | | | |
| G5 | Groups across several objects, and on parts and lines | open | | | |
| G6 | Only this one | open | | | |
| G7 | Find, with places one can jump to | open | | | |
| G8 | Links and notes | open | | | |

## V · Constraints

| No. | Requirement | State | Where | Proof | Note |
| --- | --- | --- | --- | --- | --- |
| V1 | Places with `also`, `not`, `fit`, `slack`, `whole`; punctuation never counts | open | | | |
| V2 | Verdicts right, close, wrong, not yet, not judged | open | | | |
| V3 | Groups matched by content, not by name | open | | | |
| V4 | `must`, `should`, `bonus`, `never`, points; bonus never in the denominator | open | | | |
| V5 | `live` for what is measured, Check for judgements | open | | | |
| V6 | One message at a time; help grows only after a change; the state goes grey after a change | open | | | |
| V7 | Never the words of the solution before the end | open | | | |
| V8 | Good sentences without any `say`, in three languages | open | | | |
| V9 | Points reach the criteria | open | | | |
| V10 | `samples`; `checks` kits | open | | | |
| V11 | All cases of the table in section 12 | open | | | |

## S · Several objects, tasks, help

| No. | Requirement | State | Where | Proof | Note |
| --- | --- | --- | --- | --- | --- |
| S1 | Shelf; second object below on a phone, beside on a wide screen; divider | open | | | |
| S2 | Each scrolls and zooms by itself; a link number brings the other one along | open | | | |
| S3 | Three zoom levels | open | | | |
| S4 | Task list over the bench, as list and as tree: done, open, locked with a reason | open | | | |
| S5 | A task can be unfolded: what to do, what is fulfilled, what is missing | open | | | |
| S6 | Check for a task; what is measured ticks itself; done stays done | open | | | |
| S7 | Kinds: work, questions, write, and mixed | open | | | |
| S8 | Questions of towers and groups used again in a task, also as a gate with `pass` | open | | | |
| S9 | All four combinations of 9.3 can be imported | open | | | |
| S10 | A right answer in the laboratory counts for group and tower | open | | | |
| S11 | A question answered on the bench can be asked outside a laboratory | open | | | |
| S12 | Help in four steps, also as a detour into the world | open | | | |
| S13 | The last task alone on an empty bench (`alone`) | open | | | |
| S14 | One laboratory can require another (`requires`), as a recommendation | open | | | |
| S15 | All cases of the table in section 12 | open | | | |

## R · Calculator

| No. | Requirement | State | Where | Proof | Note |
| --- | --- | --- | --- | --- | --- |
| R1 | In the whole app at every place where a number is entered; the rule and the key `calculator` | open | | | |
| R2 | Every calculation stays as a line | open | | | |
| R3 | Drag and tap results into lines, answers, gaps, notebook, parts; numbers from there into the calculator | open | | | |
| R4 | Linked results; correcting an early line corrects all later ones, the old value visible for a moment | open | | | |
| R5 | Dropped onto a value it replaces it | open | | | |
| R6 | Errors in words; no circles | open | | | |
| R7 | The answer follows until it is checked | open | | | |
| R8 | Key sets and constants as data; the check warns when keys are missing | open | | | |
| R9 | Own keys, real keyboard, folding away, open across questions | open | | | |
| R10 | Kept with the learner; the way stands beside the solution | open | | | |
| R11 | Constraints can read the lines; consequential errors recognised, or a reason why not | open | | | |
| R12 | All cases of the table in section 12 | open | | | |

## P · Program

| No. | Requirement | State | Where | Proof | Note |
| --- | --- | --- | --- | --- | --- |
| P1 | Program as an object with lines from a kit | done | pages/motion/program/programModel.ts, bench/kits/program-base.json, bench/originals.ts | app-program-check 13/0 (sections 1, 13) | statements described like tools: words, places, ask, do; en/de/pl |
| P2 | Controls things in a scene, in its time, with a limit | partly | pages/motion/program/programRun.ts, program.worker.ts, programClient.ts, ProgramView.tsx | app-program-check 13/0 (sections 2, 3, 5); `pictures/PROGRAM/phone-three.png`, `pictures/PROGRAM/phone-stopped.png` | sets parts of its scene or a small table, step by step in a worker, stops with a sentence; open: playing values into a scene object lying beside it on the same bench |
| P3 | Checked by the goal language; ticks itself | done | pages/motion/program/programRun.ts, objects/programObject.ts | app-program-check 13/0 (section 2); `pictures/PROGRAM/phone-three.png` | fresh run after every change, latest wins; lines over time (never both green, at least 5 s) |
| P4 | Usable by tapping on a phone | done | objects/programObject.ts, ProgramView.tsx, ProgramEditor.tsx | app-program-check 13/0 (section 4); `pictures/PROGRAM/phone-blocks.png`, `pictures/PROGRAM/land-blocks.png`, `pictures/PROGRAM/narrow-blocks.png`, `pictures/PROGRAM/desk-blocks.png` | insert/move/remove/set by tapping; groups, notes, links, find; no overflow at 360 px |
| P5 | Python questions on the bench | partly | objects/pythonObject.ts, PythonView.tsx, cogita/CodeAnswer.tsx (CodeEditor) | app-program-check 13/0 (section 6); `pictures/PROGRAM/phone-python.png` | cases are goal lines ticking from the unchanged runner; open: mounting on the real bench of a question (W10 package) |

## Z · Around it

| No. | Requirement | State | Where | Proof | Note |
| --- | --- | --- | --- | --- | --- |
| Z1 | Old laboratories, kits and stored benches work, nothing a learner built is lost | open | | | |
| Z2 | All words in three languages | open | | | |
| Z3 | Style counts not raised | open | | | |
| Z4 | New checks: bench, calculator, verdicts, tasks and questions, stage, tour and arrow, laboratory on the map, ledger | open | | | |
| Z5 | Guides and log written | open | | | |
| Z6 | The whole ledger gone through against the running app | open | | | |
