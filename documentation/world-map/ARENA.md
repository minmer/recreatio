# The arena: conquering, repetition and stories (2026-12-25)

What the owner asked for, in their words: "this should be the main background during the conquering. And one after the other is going
into the front, and there's information who is asking … a little bit like in a quiz show … full screen"; "hovering … on the different
knowledge guardians, I should get information"; "we aren't fighting with the Guardian. The Guardian is getting someone from our side";
"I want to see the answer … after clicking the Dalej button … the Guardian that had asked gets his reaction, and then the next Guardian
gives his question"; "normally they are white … he can be only green, yellow, orange, or red … a consequence of how good I know his
tower"; "a repetition should be a contest with the guardians … only the guardians come who have something to repeat"; "when clicking on
a story … the speaker … should stay at the same place, not travel through the map".

## 1. The challenge screen

A challenge ("Zdobądź") has its own screen: `MapView` renders `.rg-page.rg-duel` over the whole map. The map stands still below it:
no camera flight, no guardians gathering on the map (the map's W2 gathering is replaced by this fade).

- **Layout** (`regions.css` `.rg-duel`): portrait, the arena on top (44 %) and the question card below (56 %); wide and landscape
  (≥ 52 rem), the arena on the left and the card on the right (at least 22 rem, at most 40 %). The learner's tries stand at the foot of
  the arena (`TriesBar`). Nothing covers the card's buttons (checked).
- **The arena** (`play/arena/Arena.tsx`, lazy; three.js only in `map3d/gl/arenaScene.ts`, otherwise `ArenaFlat`): one plinth per
  guardian; a region's round in the shape of its centre (`hubShape` of its rank), a tower's round round. A sub-region after the next
  gets a new arena (it fades in).
- **The asker steps forward**: the next guardian walks from his plinth to the centre in front of the basin (`arenaModel` `centre`), the
  previous one goes back first. A line beside the card's circle says who asks, how many questions he still has and his strength.
- **The card** (`ChallengeRun` → `QuestionScreen`): the ordinary CardFace. After an answer it shows right or wrong (its own verdict,
  the right answer, the explanation) and **stays until "Dalej"**. Nothing in the arena moves before that tap (`ChallengeRun.pending`).
  Only a guardian who came over is kept at once (`gaveWayWrites`), as before.
- **After "Dalej"** the reaction plays in the arena, then the next guardian steps forward and his question comes (`onAsk`).
- **The chip**: hovering a guardian with the mouse, or tapping him, shows a small box above him: his name, how many questions wait
  for the learner, his strength and how well his tower is known. A tap never answers or skips anything. ← → go from guardian to
  guardian, Escape closes. In the pause (the circle or Escape) a tap on a guardian's chip button lets him ask next.
- **The end page** (all came over, tries spent, a retreat): the last asker walks back to his plinth; the arena stays behind the page.
- **Leaving**: the end page's "Back to the map", ‹ or a retreat: the screen fades out over the map.

## 2. Life, strength, tries

| what | rule (as built) |
|------|-----------------|
| his life | the cool lights over his head: his questions still missing (`lifeOf`, the same as before) |
| a right answer | puts out the question's light at every guardian of the round that holds it (and what it covers), as before. At the asker without such a light: one of his warm lights goes out |
| his strength | the warm lights: a wrong answer gives the asking guardian one warm light (at most as many as his tower has questions) and he grows one step (at most 3). Shown as a column of warm lights at his right side, filling **from below**; many as one warm bar |
| the learner's tries | at the start: the number of distinct questions missing across every guardian of every stage of the round (one per fact: `oneEach`), `ChallengeState.tries`. Every wrong answer takes one, a guest's easier question too (`wrongs`) |
| tries spent | after that answer's reaction the round ends calmly (end `tries`: "Your tries for this round are used up", what came over stays, the close ones, "Get to know what was missing" first, the time) |

What is asked, in which order, and what counts for learning is unchanged: the tries only decide when the round ends.

No fight words: a guardian whose lights are all out **comes over to the learner's side** — he turns his colour and stays on his plinth.
The bar says "tries" (de "Versuche", pl "próby").

## 3. The guardians' colours

A guardian is **white** while his tower was never conquered. Once it was, he has a colour on a continuous gradient
**green → yellow → orange → red** by how well the tower is known now (`model/challenge.ts` `guardianTone`, the model's own measure):

| the tower (`TowerState`) | tone |
|--------------------------|------|
| never conquered (`peak` < `levels`) | white (null) |
| conquered, nothing expires (`validUntil` null) | 1 (green) |
| conquered | 0.3 + 0.7 × the share of its holding time still left: (`validUntil` − now) / (`validUntil` − `heldSince`) — just won 1, half-way 0.65, at its end 0.3 |
| conquered once, but it has passed (not conquered now) | 0.3 × the share of its questions still fresh (`fresh` / `groups`) — red |

`m3Guardians.guardianColour(hue, dark, tone)`: tone → hue in OKLCH over the stops 0 → 27° (red), 0.33 → 52° (orange), 0.62 → 92°
(yellow), 1 → 146° (green), chroma 0.15, lightness 0.66 (0.74 on a dark map), in 32 cached steps. White: lightness 0.96 (0.93),
chroma 0.014 with a breath of the tower's own hue, and a thin outline so a white guardian reads on a light ground. The same colours on
the map (2D and 3D), in the arena, in the card's circle and on the plinth's band. In a round the colours stay what they were at its
start (white and coloured side by side; a red one stays red); one who comes over turns green.

## 4. Repetition rounds

A repetition is a round in the same arena with only the guardians who have something due (`ChallengeTarget` `repeat`):

- **What is due**: the map's own rule, `wmViews.dueOf` (on a conquered tower everything not "known", elsewhere what is being learnt;
  never a suspended or implied card), mapped to question groups (`MapView.repeatDue`). The review spacing stays the learner's own.
- **Where**: the house's box ("Repeat in the arena · N", beside the saved ways: everything due in the world, the world's star as the
  arena), a region's box (its towers, the region's shape) and a tower's box (that tower). In those two boxes the entry is a quiet row
  under the tiles (`BoxSpec.after`: the three tiles stay the box's first thing); it appears only while something is due there.
- **The round**: each guardian's lights are exactly his due questions; the tries are their number. The same flow: the asker steps
  forward, the card waits for "Dalej", right puts a light out, wrong raises his strength; after a wrong answer an easier question only
  from what is lit in the round (never a new question of the foundation, never a guest).
- **What counts**: the answers are ordinary review answers (`VIA.repeat` → source `review`): they count exactly as the classic
  review does. Nothing is written when a guardian's lights are out ("everything due here is repeated"); he keeps his colour, because
  the model is held while a round runs. The colours on the map change after the round, when the model takes the answers in (a faded
  tower turns from red towards green only if the measure really changes).

## 5. Movements and their rules

| movement | rule | time |
|----------|------|------|
| the map fades out, the arena screen fades in; out again | M3 (`.mo-fade`, `.is-leaving`) | `--mo-change` 180 ms in, `--mo-close` 140 ms out |
| a new arena for the next sub-region | M3 | 180 ms |
| the gathering line (who steps into the arena) | — (a line, read time 1.2 s; reduced/off 0.9 s; a tap skips) | |
| the asker steps to the centre | W2 (walk): the previous one back 300 ms, the next sets off after 150 ms, 400 ms ease-out (550 ms in all, 400 when nobody stood there) | reduced: cross-fade; off: at once |
| the end page: the last asker back to his plinth | W2 (walk back) | 300 ms; reduced: cross-fade; off: at once |
| the next question | M9 (`.mo-next`) | 180 ms |
| the chip | M2 (`.wk-above` / `.mo-above`) | |
| right: his light goes out | W4 (grows ×2.4 and fades) | 600 ms; reduced: fades |
| right: the light reaches other guardians | W3 | 1000 ms; full motion only, not on a weak device |
| he comes over (colour turns, a nod, the plinth's band turns) | W6 | 800 ms (nod 350 ms, full only) |
| the basin's glow when one comes over | W9 | 800 ms; full motion only, not on a weak device |
| wrong: his strength rises from his feet | W5 | 600 ms |
| wrong: one of the learner's tries goes out | W4 | 600 ms; reduced: fades; off: at once |
| a story opens / closes over the map | M3-like fade of the stage (`StageSpec.fade`) | 380 ms; reduced soft; off none |

A right answer to the asker only, then the next asker: 600 + 550 = 1150 ms. With everything (W4, W3, W4, W6, W9): 3800 ms, then the
step. Never more than 5 s (`ARENA_TOTAL_MAX`). One tap on the arena jumps to the end of the reaction and of the next step. No frame
while a question waits and at rest. A weak device (< 30 fps), reduced motion and the flat picture (no WebGL) drop W3 and W9; reduced
plays W4 and W6 as fades (a right answer that brings one over: 2000 ms).

## 6. Stories

Opening a story (from the walker's card, a list or a panel) fades the map out and the story in (`WorldLandscape` `runEntry` with
`fade: true` → `stageStore` never flies the camera nor grows the place out of a clip). The speaker stays where she was touched
(`Map3D.lead(story, null)` holds her) for the whole story — between scenes nobody walks and the camera stays. Closing: the story fades
out, she walks on from where she stands.

## 7. Checks

`app-wm-arena-check`, `app-wm-challenge-screen-check`, `app-wm-challenge-check` (§11 repetition), `app-wm-guardians-check` (colours,
tone), `app-wm-motion-check` (P6, 7), `app-wm-overlay-check` (the challenge in the stage; the repetition round — the overlay harness's
`?conq=1` counts every begun tower as conquered, so its unknown cards are due), `world-stage-drive.mjs story` (S2, S3, S5).
