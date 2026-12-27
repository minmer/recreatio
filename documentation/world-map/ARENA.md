# The arena: conquering, repetition and stories (2026-12-25)

What the owner asked for, in their words: "this should be the main background during the conquering. And one after the other is going
into the front, and there's information who is asking … a little bit like in a quiz show … full screen"; "hovering … on the different
knowledge guardians, I should get information"; "we aren't fighting with the Guardian. The Guardian is getting someone from our side";
"I want to see the answer … after clicking the Dalej button … the Guardian that had asked gets his reaction, and then the next Guardian
gives his question"; "normally they are white … he can be only green, yellow, orange, or red … a consequence of how good I know his
tower"; "a repetition should be a contest with the guardians … only the guardians come who have something to repeat"; "when clicking on
a story … the speaker … should stay at the same place, not travel through the map". Later the same day: "always there should be the
dots … in a light green and a light red, so that it's clear how many lives the Guardian had left and how many is occupied … make it
coherent for all"; "from the question that was answered, the color green or red … is going to the Guardian, and the dot is changing
the color"; "this sign should be removed entirely, and instead of that there should be a back button to the map"; "a double click on
the guardian, if there is more than one guardian, in the arena mode should give a question from this guardian".

## 1. The challenge screen

A challenge ("Zdobądź") has its own screen: `MapView` renders `.rg-page.rg-duel` over the whole map. The map stands still below it:
no camera flight, no guardians gathering on the map (the map's W2 gathering is replaced by this fade).

- **Layout** (`regions.css` `.rg-duel`): portrait, the arena on top (44 %) and the question card below (56 %); wide and landscape
  (≥ 52 rem), the arena on the left and the card on the right (at least 22 rem, at most 40 %). The learner's tries stand at the foot of
  the arena (`TriesBar`). Nothing covers the card's buttons (checked).
- **The card shows the whole answer** (2026-12-26, `play/duelFit.ts`): a question that would not fit with its verdict on a phone makes
  the arena low (28 %) for the rest of the run. When the answer shows, the card scrolls so that the right answer, the verdict and the
  explanation are in the picture (never past the right answer). A new question starts at its top.
- **The chip** over a guardian (2026-12-26): where there is no room above him it stands beside him, on the side where it covers fewer
  others, and only its button takes the pointer. On a phone without room at his sides it stands under him.
- **The arena** (`play/arena/Arena.tsx`, lazy; three.js only in `map3d/gl/arenaScene.ts`, otherwise `ArenaFlat`): one plinth per
  guardian; a region's round in the shape of its centre (`hubShape` of its rank), a tower's round round.
- **Everybody in one amphitheatre** (2026-12-25, owner: "for every tower a separate guardian … 40 guardians in one amphitheater"):
  every guardian of the target stands from the start, one sector per direct sub-region (`ArenaGuardian.sector`). Up to 12 stand in
  the loose arc (`ARC_MAX`), with a gap between sectors. With more, `tiersLayout` builds a theatre behind the stage. Each sector is a
  stand of tiers rising backwards (`ArenaTier`), with aisles between the stands and one down the middle, and nobody stands behind the
  centre. The rows and column widths are searched so that every target is at least 24 px (`HIT_PX`). Each tier's plinths stand just
  above the heads in front, and every guardian keeps his plinth in his `hubShape`. The life on tiers is at most one row of dots, else
  the bar (`LIVES_PX` 6). A stand is only as high as its highest occupied tier. The asker walks along his tier to the nearest aisle,
  down it, and on to the centre (`ArenaSpot.way`). Targets (`hitCells`) cover his figure and his life, grow to 24 px and are cut apart
  where they meet. The flat picture (`ArenaFlat`) draws the same tiers, far to near.
- **All at once or in groups** (`ChallengeRun` `choiceOf` / `ChoicePanel`): with more than 12 guardians or more than one sector, the
  start's gathering shows a choice in the card's place: how many stand and in how many sectors, "All at once (40)" or "In N groups",
  and in groups which group begins (name and count). There is no timer, and "Start" stays at the foot (sticky). While the learner
  chooses, the arena dims the groups that would wait. The last choice is kept per device (`localStorage` `cg-ch-groups`) and offered
  as "your last choice".
- **The group bar** (`play/GroupBar.tsx`, above the arena, `.rg-duel-arena.has-groups`): "Group 2 of 5 · Powstanie · 6 guardians"
  and one segment per group (name, how many still stand, asking / waiting / done ✓). The active segment's fill is the M4 marker. A
  tap on a waiting segment, or a double click on a waiting guardian, switches the group. While a question is open the switch waits for
  "Dalej" (`queueGroup` → `takeQueued`) and the segment shows a still "next" — also while a reaction plays behind the next card. During
  a moment that has the screen it is at once. All at once, the bar is
  one line: "All at once · 40 guardians". Waiting guardians are greyer (`DIM_K` towards `DIM_DAY` / `DIM_DARK`) and their life is one
  short solid bar (`dimLives`). A right answer that takes one of their lives turns that segment (W3, then W4). Lit ↔ waiting changes at
  once (no movement rule fits a fade: none is used).
- **The asker steps forward**: the next guardian walks from his plinth to the centre in front of the basin (`arenaModel` `centre`), the
  previous one goes back first. The column behind the centre stays free (2026-12-25: the plinths stand in slots −k … −1, 1 … k, never
  0), so his dots never lie on the guardian behind him — in WebGL and in the flat picture alike (it paints figures and dots far to
  near, as the scene's depth does). At the top left of the card: **"‹ Map"** (en Map, de Karte, pl Mapa; at least 44 px), beside it who
  asks and one line: how many of his questions wait, his strength. The circle with the figure and its pause are gone (2026-12-25).
- **The card** (`ChallengeRun` → `QuestionScreen`): the ordinary CardFace. After an answer it shows right or wrong (its own verdict,
  the right answer, the explanation) and **stays until "Dalej"**. Nothing in the arena moves before that tap (`ChallengeRun.pending`).
  Only a guardian who came over is kept at once (`gaveWayWrites`), as before.
- **After "Dalej"** (2026-12-25, owner: "the animation with the dot in the arena should be parallel to the appearing of the new
  card") the next question comes **in the same tap**: the old card leaves where it stood (a still copy fades out rising 6 px, 140 ms)
  and the new one comes in (M9, 180 ms; it can be answered at once and takes the keyboard's focus), while the spark flies from the
  chosen option of the old card (measured before anything changed) to the asker's dot, which turns when it lands. The reaction, those
  who came over and a new group's line then play in the arena **behind the card** (`MapMoment.behind`), one after the other; the next
  guardian walks to the centre after the reaction (the arena keeps that order, `onAsk` is called at once). The answer's own line is for
  screen readers only; "came over" and the next group's line stand at the arena's foot over the tries (`.rg-duel-note`), never where
  the card is. Keys belong to the card (no Enter / Space skip behind it); Escape is "‹ Map" at once; a tap on the arena still jumps
  to the end. A new answer while the arena still plays simply starts its own reaction. Only when the round ends (everybody came over,
  the tries are spent) does the card wait for the reaction, held (`QuestionScreen.hold`: `inert`), and then the end page comes.
- **The card grows** when the answer is revealed (owner: "also think about the growing of the card"): the verdict, the right answer
  and the explanation are uncovered downwards in 180 ms (M9 `.mo-grow`, clip-path; measured after the layout, before the picture, so
  the larger card never jumps). Where the card stands centred beside the amphitheatre (a wide screen) a size change moves the whole
  question screen: it settles from where it stood (M9 `.mo-settle`, translate, 180 ms), so neither "‹ Map" nor the card jumps — on
  the reveal and on the swap. Reduced: the added part fades in and the screen stands at once; off: at once. The keyboard stays on the
  card: was the focus on the old one, the new question takes it (its field, else its first answer).
- **The chip**: hovering a guardian with the mouse, or tapping him, shows a small box above him: his name, how many questions wait
  for the learner, his strength and how well his tower is known. A tap never answers or skips anything. ← → go from guardian to
  guardian, Escape closes.
- **He asks next** (2026-12-25): a double click or double tap on a guardian (the same one twice within 500 ms, `Arena.PICK_MS`), or
  the button "Let him ask next" in his chip (the keyboard's way: ← →, Tab, Enter). Only while more than one guardian still has lives,
  never on one who came over nor on the one asking (`Arena.pickable`). The host passes it to the run (`ChallengeRun` `pick` →
  `preferGuardian`). 2026-12-25 (owner: "after double-clicking of a guardian, the question should be the same, so that there's not
  the possibility to change the question by double-clicking the guardian"): **the open question never changes** — not its card, its
  variant or the order of its options. With a question open (answered or not) the pick only decides who asks next: he asks after its
  answer and "Dalej"; meanwhile a still word "Next" stands over his dots (`Arena` `next`, `.cg-arena-next`, no movement; his chip
  says "Asks next" and has no pick button). A pick of the one asking now does nothing. During a moment that has the screen (the
  gathering) the moment ends with him at once; a moment behind the card is a question open (he asks after it). He steps to the centre with the usual W2 walk. An answer reaches the run only
  after its verdict is painted (CardFace `afterPaint`, at most 250 ms): the pick is decided after that picture, so it lands in the
  answer's state.
- **The end page** (all came over, tries spent, a retreat): the last asker walks back to his plinth; the arena stays behind the page.
- **Leaving**: "‹ Map" or Escape during the questions ends the round as a retreat with nothing lost (an answer on the card is taken
  on; it was recorded when given, a guardian who came over was kept at once) and goes **straight back to the map**, without the end
  page. It waits for the verdict's picture as the pick does, so an answer given just before is never dropped. In a talk with a person the same button is "Later". The end page's "Back to the map" and the stage's ‹ fade the screen out too.

### The calculator on the question screen (2026-12-27, the owner, tested on his phone)

- **One input.** The question's own field is the only one: the calculator's keys write into it at its caret, and the calculator has no field
  and no "Check" of its own (only the workbench keeps one, `CalcFieldReg.slot`). While its keys show, the field has `inputmode="none"`, so the
  phone's keyboard stays away; closed, the numeric keyboard comes as before.
- **It takes the arena's place** (`CalcDockSlot column` in `.rg-duel-arena`, `.rg-duel:has(.calc-dock)` in `regions.css`): portrait, on top with the
  question under it; landscape, in the left column with the question, its field and "Check" in the right one, which scrolls by itself. The
  tries stay visible at the foot of that place. Closed, the scene is there again. In a talk with a person the same (`.rg-talk-calc`).
- **A new question starts with an empty strip** (`calcHub.perQuestion`): line and history belong to one question. Only a laboratory
  (`lab:…`) keeps one strip for all its tasks. The same open question shown again keeps its lines.
- **A quiet word beside the field** says how the number is meant: "Estimate", "In your head", "With the calculator" (the question's `"mode"`,
  `calcRule.readQuestionMode`; guide-kits 13.8). `"calculator": false`, or "estimate" / "mental" without `"calculator"`: no calculator button.
- No formula sign stands raw: the name of a question above its lines goes through `TexText`.

## 2. Life, strength, tries

| what | rule (as built) |
|------|-----------------|
| his life | **one row of dots** over his head, one for each question of his tower: a **light green** one for each question that is **known** (knowness ≥ 10 %, `knownAt`) when the round starts, also when it is due for repetition, and for each one answered right (or proven by another one, W3) in this round; a **light red** one for each other question, also when its last answer was right (`lifeOf`; `takenOf` counts the green ones). The green ones stand first from the left. A row too wide for his room: the dots come closer down to 62 % of their pitch, then wrap into a second row. ONE dot size and spacing per arena, chosen so the longest life fits (`arenaLives`). 2026-12-25 (coordinator: the dots were tiny and wrapped into many rows): a dot is never smaller than **8 px** on the screen (its ring included, at the farthest guardian: `DOT_MIN_PX`, `ArenaLayout.px`); when the longest life would need more than two rows of such dots, **every guardian of the arena shows one segmented bar** instead: the same dark frame as wide as his room over everybody (1.5 px round the segments), in it one 7 px high segment per question of his (light green first), 1 px apart while a segment is at least 4 px wide (else they join into one filled bar). The turn (W4) grows a segment's height only; a new one (W5) grows in. The camera keeps room for three rows |
| known questions | are not asked (2026-12-26, the owner), also when they are due — except in between, so that the only open question never comes twice in a row (below); what is due comes in a repetition round (§4), whose dots have their own colours |
| a right answer | puts out the question's light at every guardian of the round that holds it (and what it covers), as before: that dot turns green **and stays green until the round ends, however long it takes**. At the asker without such a light: one of his warm lights goes out (the total stays) |
| his strength | a wrong answer to a question still red gives the asking guardian one warm light (at most as many as his tower has questions): **a new light red dot in the same row**, and he grows one step (at most 3). The growth shows the strength; no strength column any more. His chip and the line beside "‹ Map" name it ("Strength: 2") |
| the learner's tries | at the start: the number of distinct questions missing across every guardian of the round (all of them stand; groups or not) (one per fact: `oneEach`), `ChallengeState.tries`. Every wrong answer takes one, a guest's easier question too (`wrongs`; a guest only comes in a cascade and larger arenas, below) |
| tries spent | after that answer's reaction the round ends calmly (end `tries`: "Your tries for this round are used up", what came over stays, the close ones, "Get to know what was missing" first, the time) |

The order of the questions is unchanged; the tries only decide when the round ends.

**Always a change of the question** (2026-12-27, owner: "if one question is the only question that is false … the remaining dots can be answered by
other questions, the less known questions from this group, so that there is every time a change"). The same question never comes twice in a
row while there is another one. A guardian with extra red dots and only the question just asked puts another question of his tower in
between: one not asked in this round yet, among those the least known (`fillersOf`). A right answer to it turns one of the extra red dots
green; then the open question comes again. Five red dots from one question: the question, another, the question, another, the question — won.
The open question itself still has to be answered right for its own dot. In a repetition only questions learnt before come in between; a
tower with a single question lets another guardian of the round go first (not in a repetition of one tower, nor at a tower conquered before), and only
when nobody else has anything the same question comes again. **One mistake is one red dot:** a wrong answer to a question whose dot was
green turns it red, without an extra one.

**What a round wins** (2026-12-26, owner: "knowness is the one measure for winning and keeping towers"): the guardian gives way when all his
dots are green; his tower is won at that moment with every level (the mark `~gave.<run>.<tower>`), also when a question answered early in a
long round has sunk below 10 % meanwhile. A round that ends otherwise loses nothing: its right answers count like any others, and when
three quarters of a tower's questions are known at once the tower is won by itself (COGITA.md "Winning and keeping towers"). Until that
day the answers of a broken-off round had counted for nothing.

No fight words: a guardian whose lights are all out **comes over to the learner's side** — he turns his colour and stays on his plinth.
The bar says "tries" (de "Versuche", pl "próby").

**How the tries look** (2026-12-25, the owner):
- Every try always stands: one dot each, up to 12. With more, one bar shows "left of all" beside it.
- The tries left share one colour from the guardians' tone ramp (`triesHue`: all left is green, then yellow, orange and red as they
  run out).
- A spent try is a grey dot, or the grey part of the bar.
- A coloured dot keeps a dark edge, at least 3:1 against the pill.
- The colour changes together with the light going out (W4); there is no motion of its own.
- Checked in `app-wm-tries-check.mjs`.

## 3. The guardians' colours

A guardian is **white** while his tower was never won. Once it was, he has a colour on a continuous gradient
**green → yellow → orange → red** by how much of the tower is still known (`model/towers.ts` `toneOf`, for the drawing
`model/challenge.ts` `guardianTone`; 2026-12-26 from knowness, without steps):

| the tower (`TowerState.phase`) | tone |
|--------------------------------|------|
| `never` won | white (null) |
| `won` | each question gives 0 (knowness 10 % or less) … 1 (100 % or more); their sum ÷ the number of questions the win needs (`needs` × `groups`), at most 1. Just won: 1 (green); when its last question sinks to 10 %: 0 (red). A tower without questions: 1 |
| `fallen` | 0 (red) |

A won tower answered once and never repeated: 1 when won, 0.62 after an hour, 0.24 after four, 0.01 after a day; repeated the next day it
stays green for three days.

`m3Guardians.guardianColour(hue, dark, tone)`: tone → hue in OKLCH over the stops 0 → 27° (red), 0.33 → 52° (orange), 0.62 → 92°
(yellow), 1 → 146° (green), chroma 0.15, lightness 0.66 (0.74 on a dark map), in 1000 cached steps (`TONE_PARTS`: no step is visible). White: lightness 0.96 (0.93),
chroma 0.014 with a breath of the tower's own hue, and a thin outline so a white guardian reads on a light ground. The same colours on
the map (2D and 3D), in the arena and on the plinth's band. In a round the colours stay what they were at its
start (white and coloured side by side; a red one stays red); one who comes over turns green.

**The dots' colours** (`m3Guardians`, beside `guardianColour`; used by the arena in WebGL and SVG and by both maps): light red
`LIFE_LEFT` OKLCH (0.78, 0.12, 27°) = rgb(251 152 141), light green `LIFE_TAKEN` (0.88, 0.13, 146°) = rgb(158 239 163); between them
(a partly right answer's spark) `lifeColour(g)` on the tones' way through orange and yellow. Each dot has a thin ring: by day
`LIFE_RING_DAY` (0.36, 0.03, 60°), at night `LIFE_RING_NIGHT` (0.30, 0.02, 270°) with a faint glow. Contrast (WCAG, checked): red
against green 1.54 : 1 (they differ in lightness too); fill against the day ring 5.2 / 8.0; the day ring against the arena's floor
7.7, its sky 8.7, the map's land 6.6 … 8.6; at night the fills alone against the arena's floor 4.0 / 6.1, the night land 4.6 / 7.1,
the sea 7.0 / 10.8. By day the fills alone would reach only 1.0 … 1.7 on the light grounds: the ring carries them there.

**On the map** (`rgGuardians.drawLights`, the 3D overlay, `WorldPillars`) the same dots: light green = what the map already knows of
his tower (`StandingGuardian.known`: his questions with a knowness of 10 % or more), light red = what is still missing (`lights`); 20 questions
are two rows of ten (at most 64 px wide while a dot is up to 5 px; close up the dots grow with him to 8 px). The legend shows the two colours.

**Where they stand on the map** (2026-12-26, owner: "one on every tower as soon as single towers can be seen, without choosing one"): at every
tower with questions **that stands at its full height** (2026-12-27, owner: "the guardian on the tower should be only shown when the tower is
displayed fully … also the flags"): on the towers of the deepest region one is in, once they have finished growing (`M3Tower.small`,
`GuardTop.small`, 2D `standsFull`). Above that level the towers are small discs without guardian, banner or star; what is won still shows by
the pale top or the knowledge circle and by the paved ways. Who comes down to what is chosen is seen all the same.
Won: he holds the banner of his tower in his hand and has no dots; what is known, due and not known shows the **knowledge circle** on the
tower's top (`map3d/m3Circle.ts`), its numbers stand in the tower's box. Fallen: full red and solid. When a tower not won is chosen, the
guardians of the towers beneath that a challenge "with foundation" would take on come down and stand round it; when a centre is chosen,
everybody of its region who is not won (W2). Decisions and measures: [map-decisions.md](map-decisions.md), last section.

**Every size** (2026-12-26): the whole world (the house on the map: "Conquer the whole world", `ChallengeTarget` region with the root), a
region, a sub-region, a tower, a tower with its foundation. This replaces the placement test ("Check what you already know"): who knows a
lot already conquers the size they trust themselves with.

## 4. Repetition rounds

**A repetition holds only what this learner has answered before** (owner, 2026-12-26: "I clicked on repetition and then got an information
that wasn't done by me"). This replaces the rules of 2026-11-12/14/15 that also let in cards of credited towers and of the ground before a
step. `LearnerInput.asked` names the questions with an answer; `wmViews.dueOf`, `wmPlan.reviewBefore`, `homeRepeatPool` and every
repetition the host starts (`WorldLandscape` `scopeOf`) use only those. A fading region where nothing was ever answered offers its
tower to learn, not a repetition. A conquered tower's box has one repeat button.

A repetition is a round in the same arena with only the guardians who have something due (`ChallengeTarget` `repeat`):

- **What is due**: for the world, a region and a tower not won, the map's own rule, `wmViews.dueOf` (what is being learnt, on a
  conquered tower everything not "known"; never a suspended or implied card, never one not answered yet), mapped to question groups
  (`MapView.repeatDue`). **At a won tower itself** (2026-12-26) the measure says it, with the numbers of its knowledge circle
  (`model/challenge.repeatAt`): every group between 10 and 100 %, and those below 10 % that were answered. The review spacing stays
  the learner's own.
- **Where**: the house's box — since 2026-12-27 a choice of its own beside Learn and Listen, **"Repetition"** (pl „Powtórka”), with the number of its
  questions, seen at once and only while something is due (everything due in the world, the world's star as the arena); a region's box (its towers, the region's shape) and a tower's box and page (that tower). In the boxes of a region and of a
  tower not won the entry is a quiet row under the tiles (`BoxSpec.after`: the three tiles stay the box's first thing); at a won
  tower it is the first button. It appears only while something is due there.
- **The dots** (2026-12-26, owner: "the colour … is referring to the knowness and is gradual from red by yellow to green"): one per
  question of the round, the best known first, each in the colour of how well it is known now, without steps (`repeatDots` →
  `ArenaGuardian.dots` 0 … 1 → `lifeColour`, 256 cached steps). Right: its dot turns green (W4). Wrong: its dot turns red while the new red
  one comes in (W5). A conquest keeps light red and light green.
- **One round, everybody together** (2026-12-27, the owner): all guardians of the round stand in the arena at once, never split into groups,
  and the questions come **in random order across them** (`mixedOf`; the more somebody still has, the likelier he is next) — never the same
  guardian twice in a row while another one has a question, also after a wrong answer. A round takes at most 24 questions of at most
  12 guardians (`REPEAT_QUESTIONS`, `REPEAT_GUARDIANS`); when more is due, the least known come first (`repeatRound`) and the choice says
  "24 of 60"; the rest is still due and comes next time. What counts has not changed.
- **The round**: each guardian's lights are exactly his due questions; the tries are their number. The same flow: the asker steps
  forward, the card waits for "Dalej", right puts a light out, wrong raises his strength; after a wrong answer an easier question only
  from what is lit in the round (never a new question of the foundation, never a guest).
- **What counts**: the answers are ordinary review answers (`VIA.repeat` → source `review`): they count exactly as the classic
  review does. Nothing is written when a guardian's lights are out ("everything due here is repeated"); he keeps his colour, because
  the model is held while a round runs. The colours on the map change after the round, when the model takes the answers in. A fallen
  tower is won back in the arena like one never won, or by itself when enough of its questions are known again; one right answer in a
  repetition holds a tower that warns.

2026-12-26 (owner: "give the repetition and conquering of a tower the same layout as the arena"): every conquest and repetition uses this
screen, also when the way or "Repeat (n)" in a conquered tower's box starts it (`MapViewHandle.conquer` / `repeat`). "Conquer fully" is a
run through all cards with its own rules (`wmRuns.ts`), shown in the same layout by `play/RunArena.tsx`: one dot per card, green when right.

**An easier question first.** After a wrong answer the next question may come from a tower below (the foundation of what went wrong), so
another guardian steps forward; then the first one asks again. The card says so in one line (`ChallengeRun`, `easier`).
**Not in a repetition, and not for a tower that was already conquered when the run began** (owner, 2026-12-26): there the easier question
comes only from the same tower's own lit questions; if it has none, the same guardian asks again (`model/challenge.ts` `easierOf`).
**Nor for one chosen tower** (2026-12-27, the owner: "no other guardian joins"): "Conquer · only this tower" is one guardian from the first question to
the last; the easier question, and the one in between, is his own. The step down to the foundation belongs to "Conquer in a cascade", a region
and the world.

## 4a. A won tower's box, the centre's box, the panel's edge (2026-12-26)

- **A won tower** (`MapView.wonBtns`): its circle in numbers, its levels, its star in words (`KnowCircle`, `m3Banner.starOf`: gold "Fully won";
  empty "Not fully won yet: a round without a mistake is missing, after which you know every question of this tower") and at most two buttons: "Repeat (n)" and
  "Conquer fully". While it warns (`TowerState.warns`), one line says so in words ("Your knowledge is fading: repeat it before the tower
  falls"; "within a day" only when `fallsAt` is less than 24 hours away). No next step and no road: these stand at the centre, in the menu and on the map. Its page shows the same buttons.
- **The star** (2026-12-27; the owner: "There was everything right in this round. Do you know why?"). Until then only "Conquer fully" gave it; a round in
  the arena stored that the tower was won and never that it was won without a mistake. Now every round gives it, winning or repeating: the
  tower's guardian has given way, no question of the tower was answered wrongly in this round, and every question the round did not ask was known when it
  began (`model/challenge.ts` `flawlessRuns`, stored like a run of "Conquer fully": `learner.keepRun`). Per tower: a mistake at one tower of a region
  takes no star from the others. Rounds from before are read from their mark and their answers (`flawlessBefore`); nothing is asked again.
  Limit: a round broken off after a mistake and begun again asks only what is still open, so the star can come with the second one.
- **A tower not won** (2026-12-27, the owner): three buttons under each other, in this order: "Teach me" (pl „Naucz mnie”; the filled one: the path that
  explains the tower), "Conquer in a cascade", and last "Conquer · only this tower" (`play/challengeBox.ts`).
- **The centre**: closed Learn, Listen and, while something is due, Repetition (a laboratory only where one of the first two has nothing);
  "Everything possible now" unfolds learn, listen, laboratories, repetition.
- **The invitation** says one word ("Here"); what waits is its accessible name, the reason its title.
- **Boxes and the invitation stand above the rings** of their thing (`BoxAnchor.clear`, `boxAnchor.hangOver`). Where the picture has no
  room above, the box waits whole and still at its upper edge (`data-above-stay`) while the camera glides once by what is missing
  (`data-above-lacks`) and the thing comes out from under it; the same when the centre's list is unfolded. On a low screen that list is
  lower (`.rg-home-all`), so that the centre fits under it.
- **The soft edge** (`ui/softEdges.ts` + `.wk-edges` in `ui/kit.css`): a scrolling panel fades out on the side where more is hidden, at
  most 1.75 rem and never more than is hidden. No motion of its own. Used by the card's panel, the choice of groups, the house's list,
  the pages, the travel book and the help. What sticks to the foot stands above the fade.

## 5. Movements and their rules

| movement | rule | time |
|----------|------|------|
| the map fades out, the arena screen fades in; out again | M3 (`.mo-fade`, `.is-leaving`) | `--mo-change` 180 ms in, `--mo-close` 140 ms out |
| the group bar's active segment | M4 (`Marker kind="seg"`) | |
| a group switch: waiting ↔ lit (colour, the short bar ↔ the dots) | — (no rule fits a fade: at once) | |
| right: a waiting guardian's light goes out | W3, then W4 on his short bar's segment (W6 if it was his last) | as below |
| the gathering line (who steps into the arena) | — (a line, read time 1.2 s; reduced/off 0.9 s; a tap skips) | |
| the asker steps to the centre | W2 (walk): the previous one back 300 ms, the next sets off after 150 ms, 400 ms ease-out (550 ms in all, 400 when nobody stood there) | reduced: cross-fade; off: at once |
| the end page: the last asker back to his plinth | W2 (walk back) | 300 ms; reduced: cross-fade; off: at once |
| after "Dalej": the next question comes at once (the old card's still copy leaves where it stood, the new one rises in), together with the spark | M9 (`.mo-gone` + `.mo-next`, owner 2026-12-25) | 140 ms out, 180 ms in; reduced: fades only; off: at once |
| the answer is revealed: the card grows (what was added uncovered downwards) | M9 (`.mo-grow`, clip-path, owner 2026-12-25) | 180 ms; reduced: the added part fades in; off: at once |
| a centred question screen moved by a size change (reveal, swap; wide screens) settles from where it stood | M9 (`.mo-settle`, translate, owner 2026-12-25) | 180 ms; reduced, off: at once |
| the chip | M2 (`.wk-above` / `.mo-above`) | |
| after "Dalej": the spark — a dot in the answer's colour (green right, red wrong, between for partly right) flies from the chosen option (else the verdict) to his dot that changes | the owner's change of W4/W5 (2026-12-25), `--mo-move` with a small arc, 12 px → the dot's size | 350 ms; reduced, off, a weak device: none |
| right: his dot turns light red → light green | W4 (the owner's change: it grows to 1.4× and settles, `--mo-out`) | 600 ms; reduced: the colour only |
| right: the light reaches other guardians | W3 | 1000 ms; full motion only, not on a weak device |
| he comes over (colour turns, a nod, the plinth's band turns) | W6 | 800 ms (nod 350 ms, full only) |
| the basin's glow when one comes over | W9 | 800 ms; full motion only, not on a weak device |
| wrong: a new light red dot in his row, he grows | W5 (the owner's change: the dot grows in from 0.6× and fades in; the row's other dots glide to their new places) | 600 ms; reduced: fades |
| wrong: one of the learner's tries goes out | W4 | 600 ms; reduced: fades; off: at once |
| a story opens / closes over the map | M3-like fade of the stage (`StageSpec.fade`) | 380 ms; reduced soft; off none |

A right answer to the asker only, then the next asker: 350 (spark) + 600 + 550 = 1500 ms in the arena — the next question no longer
waits for it (it stands within one frame of "Dalej"). With everything (spark, W4, W3, W4, W6, W9): 4150 ms, then the step. Never more than 5 s (`ARENA_TOTAL_MAX`). One tap on the arena jumps to the end of the reaction and of the next
step. No frame while a question waits and at rest. A weak device (< 30 fps), reduced motion and the flat picture (no WebGL) drop the
spark, W3 and W9; reduced plays W4 and W6 as fades (a right answer that brings one over: 2000 ms). The spark is a page element over
the arena (`.cg-arena-spark`), placed every frame from the arena's projection; it starts where `ChallengeRun` measured the answer at
"Dalej" (`MapMoment.spark`).

## 6. Stories

Opening a story (from the walker's card, a list or a panel) fades the map out and the story in (`WorldLandscape` `runEntry` with
`fade: true` → `stageStore` never flies the camera nor grows the place out of a clip). The speaker stays where she was touched
(`Map3D.lead(story, null)` holds her) for the whole story — between scenes nobody walks and the camera stays. Closing: the story fades
out, she walks on from where she stands.

## 7. Checks

`app-wm-calculator-check` (the calculator on the real question screen, 390×844, 844×390 and 740×330: one field, nothing covered, the arena's
place, a new question empty, the word beside the field), `app-calculator-check` (11b: the strip per question, the caret),
`app-wm-home-check` (the centre's choices), `app-wm-arena-check` (dots, the spark, the double click / tap and the chip's button; 4b: theatres of 13–600 in sectors, targets ≥ 24 px
or the stated least on a phone, waiting guardians, the flat tiers), `app-wm-challenge-screen-check` (the back button, the spark's start,
the pick; 4/4b: the choice, the kept choice, the group bar, a switch that waits for "Dalej" and one at once in a moment),
`app-wm-challenge-check` (§8 sectors and groups: 30 / nested / own towers / 40 in 4 / 600, tries of the whole run, lights out at every
holder; §11 repetition), `app-wm-guardians-check` (colours, tone, the dots'
grid and contrast, the maps' canvas), `app-wm-motion-check` (P6, 7), `app-wm-overlay-check` (the challenge in the stage; the repetition round — the overlay harness's
`?conq=1` counts every begun tower as conquered, so its unknown cards are due), `world-stage-drive.mjs story` (S2, S3, S5).
