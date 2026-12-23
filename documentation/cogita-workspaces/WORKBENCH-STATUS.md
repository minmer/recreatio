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
| M5 | The question at loading (`WorldInvite`) is gone; the map opens full screen at its own address | done | WorldLandscape.tsx (no invitation), ui/stage/usePlace.tsx (address openers) | app-wm-loading-check 71/0; app-world-stage-check 70/0; `pictures/STAGE/C6-1-map-390x844.png` | the map opens at once at its address, full screen; WorldInvite.tsx itself still to delete |

## L · Laboratory on the map

| No. | Requirement | State | Where | Proof | Note |
| --- | --- | --- | --- | --- | --- |
| L1 | No fortress, no seals, no defenders, in picture and words, in three languages, in guides and checks | partly | locales worldChecks/cogitaRegions/cogitaMap3d/cogitaDataFormat (en/de/pl), map3d/gl/models/ruin.ts (fortress.ts deleted), templates/cogita guides | app-wm-lab-stage-check 43/0 (locale scan: 0 words); `pictures/RUIN/stages-near.png` | no word left in locales and guides, no fortress drawn; left: dead label code in Map3D.tsx, defenders still computed in rgDraw/rgView, title of app-world-model-check; code names fortressOf/VIA.fortress kept for stored data (WB-RUIN-2) |
| L2 | All laboratories look exactly the same; nothing of their content is shown on the map | done | map3d/gl/models/ruin.ts, m3FromRegions.ts | app-wm-lab-stage-check 43/0 (two labs of different subjects, same picture at 0/4/10) | one house everywhere, scaled only by labSize, faces south |
| L3 | Stages 0 to 10 as in C.8, by the share of finished tasks; the first task reaches stage 1 at least | done | worldmap/model/labStage.ts | app-wm-lab-stage-check 43/0 (sections 1-2) | weighted tenths rounded down; first finished task at least 1; zero weights count tasks |
| L4 | Stage 10 only when everything is done; several stages are built one after the other | done | model/labStage.ts, map3d/m3Anim.ts | app-wm-lab-stage-check 43/0 | 10 only when all done; 750 ms per stage, at most 4.5 s, reduced motion jumps |
| L5 | What has been built never decays | done | model/labStage.ts (max of kept and computed), cogita/learn.ts keepModelValues (keeps ~labstage.), WorldLandscape.tsx (writes labStages.write) | app-wm-lab-stage-check 43/0 (section 3) | never decays in the model; the learner's writer keeps ~labstage. so the server copy holds it |
| L6 | Going in: calm approach, then the bench; one setting reduces it to a soft change | partly | ui/stage/stageSettings.ts, regions/MapView.tsx (approach), WorldLandscape.tsx (labShown) | app-world-stage-check 70/0; app-wm-lab-stage-check 43/0 | approach and its setting; a higher stage waits until the learner is back on the map; open: seen with a real laboratory |
| L7 | The logic gives only a number; the look can be exchanged | done | model/labStage.ts (number) vs map3d/gl/models/ruin.ts (look) | app-wm-lab-stage-check 43/0 | the logic gives only a number |
| L8 | Flat map and weak graphics: symbol with three states; drawing stays cheap | done | worldmap/labMark.ts, WorldPillars.tsx, map3d/gl/models/ruin.ts | app-wm-lab-stage-check 43/0 (at most 4 meshes for 40 labs, none without labs); `pictures/RUIN/symbol-2d.png` | flat symbol in three states; real WebGL render: 67 calls without labs, 72 with 11 labs |
| L9 | Paths from the towers it needs; going in always possible | done | regions/rgDraw.ts (roads from each needed tower, overgrown while it is missing), regions/rgPlace.ts, regions/MapView.tsx (lab panel) | app-wm-lab-place-check 35/0; app-wm-map-check (road case); app-world-stage-check 70/0; `pictures/RUIN/among-1280x800.png` | roads from the towers it needs, overgrown while a tower is missing; the panel names what would help and always offers Go in; to be seen in the running app in the final pass |
| L10 | Stored data stays readable, the rank counts as before, the concept is amended | done | model/evidence.ts (via fortress: read), model/ranks.ts unchanged, documentation/cogita-world-concept.md (amendment 2026-12-22) | app-world-model-check 135/0; app-wm-lab-stage-check 43/0 | noticed: the running map never passed labs to useWorldModel (also before), so Meister does not ask for labs there; see final report |
| L11 | A picture of all eleven stages, near and far, stands first in the report | done | map3d/gl/models/ruin.ts | `pictures/RUIN/stages-near.png`, `pictures/RUIN/stages-far.png`, `pictures/RUIN/stages-farther.png`, `pictures/RUIN/stages-near-dark.png`, `pictures/RUIN/owner-sketch.png` | redone 2026-12-23 after the owner's two requests: labs placed, raised and sized like towers; no plate, the grass shows |

## W · World

| No. | Requirement | State | Where | Proof | Note |
| --- | --- | --- | --- | --- | --- |
| W1 | One stage: one full screen, one header, one Back; the old layers go into it | done | ui/stage/stageStore.ts, StageChrome.tsx, usePlace.tsx; ui/FullFrame.tsx and ui/Modal.tsx as places; choose/ChooseStage.tsx | app-world-stage-check 70/0 (B5); fullpage-drive 77 passed (stage rows); `pictures/STAGE/desktop-stage-worksheet.png` | one full screen, one header (back, name, where it lies), one Back |
| W2 | Contract of a place (C.4); every place fills its container and never asks for `window` | done | ui/stage/placeTypes.ts, usePlace.tsx (useBoxSize), PlaceModule.tsx | app-world-stage-check 70/0 (B4); `pictures/STAGE/B4-module-1280.png`, `pictures/STAGE/B4-entered-1280.png` | the same node in a 320 x 420 module and full screen; sizes from the container |
| W3 | Laboratory: entered through its building on the map, down to the bench, and out again | partly | regions/MapView.tsx, WorldLandscape.tsx | app-world-stage-check 70/0 (B1, synthetic) | open: entering a real laboratory from its building down to the bench and out (needs the worksheet bench as a place) |
| W4 | Tower: its questions are full screen, at the tower, one after another in place | partly | WorldLandscape.tsx (tower run as a place) | world-stage-drive step 2; `pictures/STAGE/C6-2-run-390x844.png` | questions one after another in the tower's place; open: the run still shows its own title row under the stage header (C.5.9 one header) |
| W5 | Path: played on its road, ends at its tower | partly | WorldLandscape.tsx (path place) | app-world-stage-check 70/0 | the path place opens; open: the camera along its road, ending at its tower |
| W6 | Story: begins with the person on the map; scenes at the towers; travels with her | partly | WorldLandscape.tsx (story place) | app-world-stage-check 70/0 (B7) | open: the person on the map, scenes at the towers, travelling with her |
| W7 | Lesson: the same as a story, with the teacher | partly | WorldLandscape.tsx (lesson place, address) | app-world-stage-check 70/0 (B8) | open: played like a story with the teacher, driven with a class |
| W8 | Review: tower by tower; colour comes back | partly | WorldLandscape.tsx (review place) | app-world-stage-check 70/0 | the review is its own place; open: tower by tower, colour coming back |
| W9 | Contest and class on the same stage, without flights | partly | contest/ContestHost.tsx, classSession/ClassSessionTab.tsx (stage places) | app-world-stage-check 70/0 (P2) | open: driven in the running app |
| W10 | A laboratory question anywhere is the bench itself, full screen, without a card in between | open | | | |
| W11 | Going in grows from the touched thing; going out returns to it | done | ui/stage/stageStore.ts, stage.css | app-world-stage-check 70/0 (P2, B6 reduced and off) | grows from the touched element, back to it |
| W12 | The map keeps camera and state while one is inside | done | WorldLandscape.tsx (map stays mounted) | app-world-stage-check 70/0 (B1); world-stage-drive step 4 | same canvas, same camera after coming back |
| W13 | No empty screen, no spinner page, no "finished" page | partly | ui/stage/stageStore.ts (data-stage-shown gating) | app-world-stage-check 70/0 (B5) | never empty in between; open: the FinishShow slide is still a finished page |
| W14 | Detour from bench, story and question to a tower and back, everything as it was | partly | ui/stage/stageStore.ts (stageDetour) | app-world-stage-check 70/0 (B1); `pictures/STAGE/B1-detour-390.png` | detours work; open: Help in a real bench calling them |
| W15 | Calculator, notebook, sound and progress go along, always in the same place | partly | ui/stage/stageStore.ts (dock row), usePlace.tsx (StageDock), cogita/calc/calcHost.tsx (CalcDockSlot) | app-world-stage-check 70/0 (B9); `pictures/STAGE/B9-dock-390.png` | the dock row is fixed and keeps the calculator; open: the real calculator pictured there, notebook and sound placed |
| W16 | Back goes one step outwards in the world | done | ui/stage/stageModel.ts (back steps), chat/backStep.ts | app-world-stage-check 70/0 (P1, B2); world-stage-drive | panel, place, the place around it, map |
| W17 | Old addresses, tabs, "Wybór nauki", page modules lead into the same stage | done | ui/stage/stageModel.ts (worldPlaceOf), choose/ChooseStage.tsx, PlaceModule.tsx | app-world-stage-check 70/0 (B3, B8, P3); app-learn-choice-check 115/0; `pictures/STAGE/B3-address-390.png` | old addresses, tabs, Wybor nauki and modules open the same places |
| W18 | In a page module: live or a calm picture with *Enter* | partly | ui/stage/PlaceModule.tsx | app-world-stage-check 70/0 (B4) | live module; open: the calm picture with Enter for a narrow module, pictured |
| W19 | Motion short, can be skipped, respects the setting | partly | ui/stage/stageStore.ts, stageSettings.ts | app-world-stage-check 70/0 (P2, B6) | durations and the motion setting; open: a tap skips, tried |
| W20 | The story in C.6 can be played completely | partly | frontend/scripts/world-stage-drive.mjs | world-stage-drive 24/0; `pictures/STAGE/C6-1-map-390x844.png`, `pictures/STAGE/C6-2-run-390x844.png`, `pictures/STAGE/C6-4-back-390x844.png` | the drive plays the way steps; open: a test world with a story, a person, a laboratory and a detour, played end to end |

## F · Frame of the bench

| No. | Requirement | State | Where | Proof | Note |
| --- | --- | --- | --- | --- | --- |
| F1 | One bench stands, the tasks are laid on it; a change of task changes nothing | partly | pages/motion/bench/useBench.ts | app-bench-frame-check 179 passed | the controller: a change of task leaves marks, groups, hand, zoom and objects alone; open: mounted per worksheet (WORKSHEET) |
| F2 | Nothing at the side, on no size | done | pages/motion/bench/ui/Workbench.tsx, bench.css | app-bench-frame-check 179 passed; `pictures/FRAME/pl-390x844-tray.png`, `pictures/FRAME/pl-1280x800-tasks.png`, `pictures/FRAME/pl-844x390-tasks.png` | nothing beside the object at five sizes with nothing, tray or tasks open |
| F3 | Object at least 85 % of the height with the tray closed | done | pages/motion/bench/ui/Workbench.tsx (objectMin, objectMinCalc, is-calc) | app-bench-frame-check 179 passed; `pictures/FRAME/pl-390x844-plain.png`, `pictures/FRAME/pl-1280x800-plain.png`, `pictures/FRAME/pl-390x844-calc.png`, `pictures/FRAME/pl-360x740-calc.png` | 85 % with nothing open; with the calculator open the object keeps 48 % of 844 px and 43 % of 740 px, the asked number is the dock's slot, toolbox hidden |
| F4 | Object header, task line, toolbox; phone on its side in one row | done | pages/motion/bench/ui/Workbench.tsx, TaskLine.tsx, Toolbox.tsx | app-bench-frame-check 179 passed; `pictures/FRAME/pl-844x390-plain.png` | on its side task line and toolbox in one row |
| F5 | The six tabs have their new places (section 5) | open | | | |
| F6 | Questions of a task answered in the panel, the object visible above | open | | | |
| F7 | The keyboard does not cover the field or hide the object completely | done | pages/motion/bench/ui/Workbench.tsx (visualViewport) | app-bench-frame-check 179 passed; `pictures/FRAME/pl-390x844-keyboard.png` | tested with a simulated visualViewport; a real phone keyboard is to be tried in the final pass |
| F8 | Tasks, toolbox and properties unfold from below, one at a time | done | pages/motion/bench/ui/Workbench.tsx | app-bench-frame-check 179 passed | tasks, toolbox, properties: one at a time, all from below |
| F9 | Nothing changes its place by itself | done | pages/motion/bench/ui/Toolbox.tsx, Tray.tsx, trayModel.ts | app-bench-frame-check 179 passed | categories and tray entries keep their x |

## K · Templates

| No. | Requirement | State | Where | Proof | Note |
| --- | --- | --- | --- | --- | --- |
| K1 | Kits `tools`, `toolbox`, `marks`, `checks`, `lab`, `program`, and key sets, read from the import | done | pages/motion/bench/benchKits.ts, bench/kits/*.json, bench/originals.ts | app-bench-kits-check 15 passed (reading: every kind of kit in one document, also through the import, key sets included) | tools, toolbox, marks, checks, lab, program and the calculator's key sets read from one document |
| K2 | A tool is described: `on`, `with`, `when`, `why`, `ask`, `do`, `keep`, `say` | done | pages/motion/bench/benchKits.ts, bench/toolRun.ts, bench/alphabet.ts | app-bench-kits-check 15 passed (a foreign tool with every key in another language); app-bench-check 6 passed (foreign tools run, ask and undo in one step) | on/with/when/why/ask/do/keep/say all read and run |
| K3 | Only the basic steps are code (4.3) | done | pages/motion/bench/alphabet.ts | app-bench-check 6 passed (the source search: 30 files of pages/motion/bench, no subject outside the JSON); app-bench-kits-check 15 passed (unknown steps refused) | only the basic steps are code |
| K4 | `options` on marks, links and parts | done | bench/kits/bench-text.json (text part with options), bench-scene.json (values, renew) | app-bench-kits-check 15 passed (what is offered is kit data) | options on marks, links and parts come from the kit; the text model's defaults emptied, the world's own kit first |
| K5 | `use`, `params`, `extend`, `version`, `basedOn`; inside the world named, not copied | done | bench/worldKits.ts, benchKits.ts (withParams, extend) | app-bench-kits-check 15 passed (reading, take); app-lab-kit-check 46/0 | use/params/extend/version/basedOn; inside the world named, not copied |
| K6 | Nearest wins: kit of the world → laboratory → worksheet → task | done | bench/labKits.ts, benchKits.ts | app-bench-kits-check 15 passed (nearest wins); app-bench-check 6 passed (all 11 defaults set differently by world kit, laboratory and task) | world kit → laboratory → worksheet → task; a task cannot change the toolbox |
| K7 | Originals without privilege; a copy under another name behaves the same | done | bench/originals.ts, scene/kits.ts (a world copy under a shipped name wins) | app-bench-check 6 passed (originals taken away after the import change nothing; a copy under other names behaves the same) | originals have no privilege |
| K8 | No kit says anything about rows, positions or screen sizes | done | pages/motion/bench/benchKits.ts | app-bench-kits-check 15 passed (rows refused) | layout keys refused; names authors give are not layout |
| K9 | `TEXT_RULES` as expressions, old names as presets | done | pages/motion/text/textModel.ts (TEXT_RULE_PRESETS), textRun.ts | app-text-object-check 10 passed (presets equal the old engine on 120 random states); app-text-lab-check 19/0 | old names as presets of expressions |
| K10 | The import check: names, circles, five categories, three levels, steps, choices; tries the tools in the browser | done | importCheck/benchKitCheck.ts, cogita/kitReview.ts, cogita/KitReviewSection.tsx, bench/kitTrials.ts (tryTools with toolbox each entries; stock items at the places the object names: insertPlaces), importCheck/check.ts (level advice) | app-bench-kits-check 15 passed (circle, sixth category, fourth level; the import check; the dialog's review; each entries tried, the cell's six name cards included; the calculator line as advice); app-scene-object-check 9 groups passed (where a thing of the stock can be laid); app-import-check 111 pass | the dialog section is to be seen in the running app in the final pass |
| K11 | The five tests in section 12 | done | scripts/app-bench-check.mjs | app-bench-check 6 passed | the five tests of section 12 plus the source search |
| K12 | A whole method used twice with different material | done | bench/labKits.ts, bench/worldKits.ts | app-bench-check 6 passed (one lab kit, two worksheets with other material; a new version reaches both, task ids and progress stay) |  |
| K13 | Templates live in the world, once per world; no new laboratory reads the JSON in the code | done | bench/worldKits.ts, bench/originals.ts | app-bench-check 6 passed (the source search); app-bench-kits-check 15 passed (take) | templates in the world, once per world; the fallback reads bench-base data, no laboratory reads JSON in the code |
| K14 | A kit carries its trials; they run when it is brought in or changed | done | bench/kitTrials.ts | app-bench-kits-check 15 passed (trials: the originals pass on text, scene and program; a failing trial says why) | trials run when a kit is brought in or changed |
| K15 | A change of a kit replays the laboratories of the world that use it, before it is taken over | done | bench/kitTrials.ts (replayWorld), cogita/kitReview.ts | app-bench-kits-check 15 passed (a change of a world kit replays the laboratory; K15 with samples: a sample the change breaks is named, one that failed already is not) |  |
| K16 | A laboratory can only narrow a kit, never change how it works | done | bench/labKits.ts | app-bench-kits-check 15 passed (a laboratory only narrows) | words and limit allowed, a limit never widens |
| K17 | The import takes originals into the world (`take`), nothing doubled; a newer original is only reported | done | bench/worldKits.ts, cogita/json.ts (take) | app-bench-kits-check 15 passed (take; a newer original is reported, never taken over) | copies with basedOn and version, needs first, nothing doubled; key sets of the calculator too |

## T · Toolbox

| No. | Requirement | State | Where | Proof | Note |
| --- | --- | --- | --- | --- | --- |
| T1 | Up to five categories, always in the same place, icon and word | done | pages/motion/bench/ui/Toolbox.tsx | app-bench-frame-check 179 passed; `pictures/FRAME/pl-390x844-plain.png` |  |
| T2 | Tray: low stays, high closes after taking; at most 40 % | done | pages/motion/bench/ui/Tray.tsx, trayModel.ts | app-bench-frame-check 179 passed; `pictures/FRAME/pl-390x844-tray.png` | low tray stays, high tray closes after taking |
| T3 | Groups of tools as a third level inside the same tray, with ‹ | done | pages/motion/bench/ui/Tray.tsx | app-bench-frame-check 179 passed | third level with a back arrow |
| T4 | Each category remembers its last tool; "recently used" | done | pages/motion/bench/hand.ts | app-bench-frame-check 179 passed | last tool per category, recently used |
| T5 | Back to the previous tool with one tap | done | pages/motion/bench/hand.ts | app-bench-frame-check 179 passed | Esc ladder, X swaps to the previous tool |
| T6 | The tool in hand is visible in two places | done | pages/motion/bench/ui/HandChip.tsx, Toolbox.tsx | app-bench-frame-check 179 passed | hand in two places and on the cursor; the object gets the bound choices |
| T7 | Tool first and thing first, both | done | pages/motion/bench/useBench.ts, objects/sceneObject.ts | app-bench-frame-check 179 passed; app-scene-object-check 9 groups; `pictures/SCENE/frame-phone-chosen.png` | tool first and thing first; after laying a part it is chosen |
| T8 | Options of the touched thing (give to someone else, change the ohms, …) | done | pages/motion/bench/ui/Properties.tsx, useBench.ts (object tools merged) | app-bench-frame-check 179 passed; app-scene-object-check 9 groups | options of the touched thing, including the object's own tools |
| T9 | Tools that cannot be used stay visible and say why | done | pages/motion/bench/ui/Tray.tsx, toolRun | app-bench-frame-check 179 passed | an unusable tool stays and says why |
| T10 | Undo and redo for everything; one tool = one step | done | pages/motion/bench/useBench.ts | app-bench-frame-check 179 passed | one undo per tool run |
| T11 | A tap for every drag, a key for every tap; 44 px; screen reader; words fit on 360 px in three languages | done | pages/motion/bench/bench.css, ui/* | app-bench-frame-check 179 passed; `pictures/FRAME/pl-360x740-plain.png` | 44 px targets, words fit at 360 px in en/de/pl, keys for taps; screen reader labels |
| T12 | A large toolbox can grow with the tasks (`from`) and has a search | done | pages/motion/bench/ui/Tray.tsx (from, search) | app-bench-frame-check 179 passed | from keeps the place, / opens the search |

## G · Text and groups

| No. | Requirement | State | Where | Proof | Note |
| --- | --- | --- | --- | --- | --- |
| G1 | Tap a word, tap a verse number, drag sideways marks, up and down scrolls, two fingers zoom | done | pages/motion/text/TextView.tsx, textGestures.ts, textBench.ts | app-text-object-check 10 passed (gestures); `pictures/TEXT/pl-390x844-drag.png`, `pictures/TEXT/pl-390x844-marked.png` | mouse drag driven in a browser; finger gestures as pure cases, to be tried with touch in the final pass |
| G2 | Handles; no long press as the only way | done | pages/motion/text/TextView.tsx | app-text-object-check 10 passed; `pictures/TEXT/pl-390x844-close.png` | tap a handle, then the word; long press only an extra way |
| G3 | Overlapping groups | done | pages/motion/text/textRun.ts (overlap per group) | app-text-object-check 10 passed (view reading); `pictures/TEXT/pl-360x740-reading.png` | different groups overlap; a group overlapping itself merges |
| G4 | The learner makes, names, colours, renames, removes groups | done | pages/motion/bench/ui/GroupEdit.tsx, useBench.ts, text/textBench.ts | app-bench-frame-check 179 passed; app-text-object-check 10 passed | make, name, colour, rename, remove; each one undo; removing a group never deletes the part |
| G5 | Groups across several objects, and on parts and lines | done | pages/motion/bench/useBench.ts (one registry), objects/sceneObject.ts, objects/textObject.ts, objects/programObject.ts | app-bench-frame-check 179 passed; app-scene-object-check 9 groups; `pictures/SCENE/land-stock.png` | one registry across text and board: same letter and colour |
| G6 | Only this one | done | pages/motion/text/TextView.tsx | app-text-object-check 10 passed; `pictures/TEXT/pl-390x844-only.png` |  |
| G7 | Find, with places one can jump to | done | pages/motion/text/textBench.ts (find) | app-text-object-check 10 passed (find); `pictures/TEXT/pl-390x844-found.png` | expression over it, form or headword, phrase; the jump is the bench's pill |
| G8 | Links and notes | done | pages/motion/text/textBench.ts (links(), members()), TextView.tsx | app-text-object-check 10 passed; `pictures/TEXT/pl-1280x800-two.png`, `pictures/TEXT/pl-844x390-two.png` | links numbered across two texts over one run; notes through write; links() gives each link once to the verdict (linked()) |

## V · Constraints

| No. | Requirement | State | Where | Proof | Note |
| --- | --- | --- | --- | --- | --- |
| V1 | Places with `also`, `not`, `fit`, `slack`, `whole`; punctuation never counts | done | pages/motion/bench/places.ts | app-goal-verdict-check 32 passed (section 1) | slack at each end, also, not gives close with the reason, fit, whole verse; punctuation never counts |
| V2 | Verdicts right, close, wrong, not yet, not judged | done | pages/motion/bench/verdict.ts | app-goal-verdict-check 32 passed | an untouched bench is not yet |
| V3 | Groups matched by content, not by name | done | pages/motion/bench/verdict.ts (exact assignment up to 12 groups) | app-goal-verdict-check 32 passed (section 2) | no group serves two targets; a split target gets a kind remark |
| V4 | `must`, `should`, `bonus`, `never`, points; bonus never in the denominator | done | pages/motion/scene/goal.ts, bench/verdict.ts, scene/GoalList.tsx | app-goal-verdict-check 32 passed (section 2) | shown as 7 of 8 + 1; never blocks, should does not |
| V5 | `live` for what is measured, Check for judgements | done | pages/motion/scene/goal.ts (isLive) | app-goal-verdict-check 32 passed (section 2) | measured lines live, judging lines wait for Check |
| V6 | One message at a time; help grows only after a change; the state goes grey after a change | done | pages/motion/bench/verdict.ts, scene/GoalList.tsx | app-goal-verdict-check 32 passed (section 2) | never, must, should, what is right first; same state gives the same message |
| V7 | Never the words of the solution before the end | done | pages/motion/bench/verdict.ts | app-goal-verdict-check 32 passed (section 2: every message scanned) |  |
| V8 | Good sentences without any `say`, in three languages | done | locales/{en,de,pl}/benchVerdict.json | app-goal-verdict-check 32 passed (section 2, three languages) |  |
| V9 | Points reach the criteria | done | cogita/workspace/workspace.ts (Condition goal/line/points/verdict), workspaceEvidence.ts, workspaceGraph.ts | app-goal-verdict-check 32 passed (sections 3 and 10); app-workspace-evidence-check 109/0 | the worksheet check accepts bench goals of the part's questions (integrator's fix in workspaceGraph.ts) |
| V10 | `samples`; `checks` kits | done | cogita/sceneTask.ts (replaySamples, sampleNoteText), bench/kits/checks-base.json, cogita/KitReviewSection.tsx | app-goal-verdict-check 32 passed (section 4); app-bench-kits-check 15 passed (V10 in the dialog) | samples replayed in the import dialog; a target without a nearly right sample is advice |
| V11 | All cases of the table in section 12 | done | frontend/scripts/app-goal-verdict-check.mjs | app-goal-verdict-check 32 passed (section 1) | every row of the constraints table of section 12 |

## S · Several objects, tasks, help

| No. | Requirement | State | Where | Proof | Note |
| --- | --- | --- | --- | --- | --- |
| S1 | Shelf; second object below on a phone, beside on a wide screen; divider | done | pages/motion/bench/ui/Shelf.tsx, Split.tsx | app-bench-frame-check 179 passed; `pictures/FRAME/pl-390x844-two.png`, `pictures/FRAME/pl-1280x800-two.png` | below on a phone, beside on a wide screen, a divider |
| S2 | Each scrolls and zooms by itself; a link number brings the other one along | done | pages/motion/bench/ui/Workbench.tsx (onFollow), text/TextView.tsx, objects/sceneObject.ts | app-bench-frame-check 179 passed; app-text-object-check 10 passed; app-scene-object-check 9 groups; `pictures/TEXT/pl-844x390-two.png` | each scrolls and zooms by itself; a link number brings the other one along |
| S3 | Three zoom levels | done | bench/objects/sceneObject.ts, text/TextView.tsx | app-scene-object-check 9 groups; `pictures/SCENE/phone-zoom2.png`, `pictures/TEXT/pl-390x844-overview.png`, `pictures/TEXT/pl-390x844-close.png` | scene: everything, the area around the chosen part, the part with its values; text: overview, reading, close |
| S4 | Task list over the bench, as list and as tree: done, open, locked with a reason | done | pages/motion/bench/ui/TaskList.tsx, taskModel.ts | app-bench-frame-check 179 passed; `pictures/FRAME/pl-390x844-tasklist.png`, `pictures/FRAME/pl-844x390-tasks.png` | list and tree, done/open/locked with a reason; with real worksheets in the WORKSHEET package |
| S5 | A task can be unfolded: what to do, what is fulfilled, what is missing | open | | | |
| S6 | Check for a task; what is measured ticks itself; done stays done | partly | pages/motion/bench/verdict.ts, cogita/workspace/workspaceEvidence.ts (keptRecord) | app-goal-verdict-check 32 passed | judging side: check, measured lines tick, done stays done; open: Check of a task mounted in the frame |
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
| R1 | In the whole app at every place where a number is entered; the rule and the key `calculator` | partly | cogita/calc/calcRule.ts, CardFace.tsx, GapAnswer.tsx, LessonHost.tsx | app-calculator-check 21/0; `pictures/CALC/phone-1-card.png`, `pictures/CALC/gaps-phone.png`, `pictures/CALC/lesson-phone.png` | cards, gaps, choices with calculator true, lessons, contests through AnswerInput; open: number fields on the bench, lab/worksheet scopes, calculator copied onto generated cards |
| R2 | Every calculation stays as a line | done | cogita/calc/calcModel.ts, calcHub.ts | app-calculator-check 21/0 (story 10.1); `pictures/CALC/phone-2-story.png` | 2 x pi x 70, (1) x 200, (2) / 100 as lines |
| R3 | Drag and tap results into lines, answers, gaps, notebook, parts; numbers from there into the calculator | partly | cogita/calc/calcHub.ts, calcHost.tsx (useCalcDrop, CalcValue) | app-calculator-check 21/0; `pictures/CALC/desktop-drag.png` | lines, answers, gaps work; open: notebook and parts are not connected yet |
| R4 | Linked results; correcting an early line corrects all later ones, the old value visible for a moment | done | cogita/calc/calcModel.ts | app-calculator-check 21/0 (70 to 35); `pictures/CALC/phone-3-corrected.png` | old values crossed out for a moment |
| R5 | Dropped onto a value it replaces it | done | cogita/calc/calcModel.ts, calcEdit.ts | app-calculator-check 21/0 | between two signs inserted and linked; onto a value replaces it |
| R6 | Errors in words; no circles | done | cogita/calc/calcModel.ts | app-calculator-check 21/0; `pictures/CALC/desktop-keyboard.png` | division by zero, waiting for a line, domain error, circle refused in one sentence |
| R7 | The answer follows until it is checked | done | cogita/calc/calcHub.ts | app-calculator-check 21/0; `pictures/CALC/phone-5-way.png` | follows until checked, stays after, typing cuts the link |
| R8 | Key sets and constants as data; the check warns when keys are missing | done | cogita/calc/keys/basic.json, school.json, science.json, calcRule.ts, calcCheck.ts; importCheck/knowledge.ts (calcImportNotes registered, level advice) | app-calculator-check 21/0; app-bench-kits-check 15 passed (the calculator's one line is advice, its own level, never a warning) | key sets and constants as data; missing keys are warnings; the unsaid line is advice (the browser dialog gets it with CALC's follow-up) |
| R9 | Own keys, real keyboard, folding away, open across questions | partly | cogita/calc/Calculator.tsx, calc.css, calcEdit.ts | `pictures/CALC/phone-4-folded.png`, `pictures/CALC/landscape.png`, `pictures/CALC/w360.png`, `pictures/CALC/desktop-keyboard.png` | own keys, real keyboard, folding away; open: shown staying open across two questions in a row |
| R10 | Kept with the learner; the way stands beside the solution | partly | cogita/calc/calcStore.ts, calcHost.tsx (CalcKeeper), learn.ts CALC_PREFIX | app-calculator-check 21/0 (kept); `pictures/CALC/phone-5-way.png` | device and learner copies, younger wins, way beside the solution; open: no host mounts CalcKeeper yet |
| R11 | Constraints can read the lines; consequential errors recognised, or a reason why not | done | pages/motion/bench/verdict.ts (calcChain, lines()), cogita/calc/calcModel.ts | app-goal-verdict-check 32 passed (sections 5, 9); app-calculator-check 21/0 | consequential error found by computing again; otherwise the reason (notFound, noFormula) |
| R12 | All cases of the table in section 12 | done | frontend/scripts/app-calculator-check.mjs | app-calculator-check 21/0 | every row of the calculator table of section 12 |

## P · Program

| No. | Requirement | State | Where | Proof | Note |
| --- | --- | --- | --- | --- | --- |
| P1 | Program as an object with lines from a kit | done | pages/motion/program/programModel.ts, bench/kits/program-base.json, bench/originals.ts | app-program-check 16 passed (sections 1, 13) | statements described like tools: words, places, ask, do; en/de/pl |
| P2 | Controls things in a scene, in its time, with a limit | done | pages/motion/program/programRun.ts (SceneHost, makeHost), programModel.ts (drive), objects/programObject.ts (beside), objects/sceneObject.ts (driven), bench/useBench.ts (beside) | app-program-check 16 passed (sections 2, 3, 5, 9); `pictures/PROGRAM/drive-390x844.png`, `pictures/PROGRAM/drive-844x390.png`, `pictures/PROGRAM/drive-390x844-green.png`, `pictures/PROGRAM/phone-stopped.png` | drives the parts of a scene lying beside it on the bench (or its own scene, or a small table), in the scene's time, step by step in a worker, stopped with a sentence; the playback is shown on the scene but never stored |
| P3 | Checked by the goal language; ticks itself | done | pages/motion/program/programRun.ts, objects/programObject.ts | app-program-check 16 passed (section 2); `pictures/PROGRAM/phone-three.png` | fresh run after every change, latest wins; lines over time (never both green, at least 5 s) |
| P4 | Usable by tapping on a phone | done | objects/programObject.ts, ProgramView.tsx, ProgramEditor.tsx | app-program-check 16 passed (section 4); `pictures/PROGRAM/phone-blocks.png`, `pictures/PROGRAM/land-blocks.png`, `pictures/PROGRAM/narrow-blocks.png`, `pictures/PROGRAM/desk-blocks.png` | insert/move/remove/set by tapping; groups, notes, links, find; no overflow at 360 px |
| P5 | Python questions on the bench | partly | objects/pythonObject.ts, PythonView.tsx, cogita/CodeAnswer.tsx (CodeEditor) | app-program-check 16 passed (section 6); `pictures/PROGRAM/phone-python.png` | cases are goal lines ticking from the unchanged runner; open: mounting on the real bench of a question (W10 package) |

## Z · Around it

| No. | Requirement | State | Where | Proof | Note |
| --- | --- | --- | --- | --- | --- |
| Z1 | Old laboratories, kits and stored benches work, nothing a learner built is lost | open | | | |
| Z2 | All words in three languages | open | | | |
| Z3 | Style counts not raised | open | | | |
| Z4 | New checks: bench, calculator, verdicts, tasks and questions, stage, tour and arrow, laboratory on the map, ledger | open | | | |
| Z5 | Guides and log written | open | | | |
| Z6 | The whole ledger gone through against the running app | open | | | |
