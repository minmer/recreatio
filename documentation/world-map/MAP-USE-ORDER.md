# Rebuild how people use the world map: information above the thing, clear paths, one next step

(The owner's order of 2026-12-24, second version — zoom leads into the levels, finger and mouse — kept as written. Status and decisions: `map-decisions.md`, section "2026-12-24".)

You are working in the repository `minmer/recreatio`, in the Cogita world map (`frontend/src/app/cogita/worldmap/`). Build all of this in one go and check it in a real browser before you report.

This order was written against commit `ce19e4f`. If the code has moved on, trust the code and keep the intent. Where this order disagrees with an older decision in the documentation or in a code comment, this order wins (section 10 lists the known cases).

---

## 1. What is wrong today

- **People do not know what to do.** A new person sees dark towers, several rows of controls and a chip "1 sytuacja". Behind it is only "Atakuj".
- **Information comes from the side or the bottom.** `MapSheet` is a card at the right edge on a wide screen and a sheet at the bottom on a narrow one.
- **A finger needs two taps** (`pointAt` in `MapView.tsx`: the first tap shows a line, the second acts), a mouse needs one. An open sheet also swallows the next tap.
- **Paths are almost invisible** (`QUIET = 0.25` in `m3FromRegions.ts`), and one cannot see which ones have been walked.
- **Paths steal taps.** The owner wanted to enter a region several times and got a path instead. At level 2 every faint path is a target (`pickRoads`), with a wide reach for fingers.
- **Region borders and paths look alike.** Both are thin lines. In addition, the frontier of one's own land (`#FF6A2B`) and the paths (`PATH_ORANGE`) are both orange.
- **A tap throws people back out.** Zoom moves only the camera, the level stays. Somebody who has zoomed in close to a tower and taps it gets its region instead (`resolve` in `MapView.tsx`), and the camera flies back to the overview of the region.
- **Nothing says what a region is for**, how its story, towers and laboratories belong together, or what conquering it brings.

## 2. The rules (they decide whenever something below is unclear)

1. **Information hangs above the thing it belongs to.** Never at the left, the right or the bottom, on any screen size.
2. **It belongs to the world, not to the screen.** Push the world and the information moves with it. Push the thing out of view and its information is gone too.
3. **One tap, never two.** No double tap, no long press, nothing that exists only on hover. Finger and mouse do the same.
4. **Very little text.** A name, one short line, at most three buttons.
5. **One moves through the world by tapping the world.** No extra "enter" button.
6. **There is always exactly one next step.** Everything else stays possible.
7. **Nothing is hard-coded.** No region, story, tower or text of a particular world in the code. What an author must say comes through the JSON import.
8. **Phone and computer have the same structure.** Only sizes differ.

## 3. The box above the thing

One component for every kind of thing. It replaces `MapSheet`, the tower buttons, the walker's card and the panels for region, Start, story, lab and path.

**Where it hangs**

| Thing | Anchor |
|---|---|
| The whole world | above Start |
| A region or sub-region | above its centre: its hub (`rgHubs.ts`; every region has one) |
| A tower | above its top |
| A laboratory | above its roof |
| A person who tells a story | above the head, also while walking |
| A path | above the middle of the path |

The pattern exists already: `placeWalkerCard` in `Map3D.tsx` places the walker's card in every frame without React state. Generalise it, and do the same for the simple 2D picture. **One change is essential:** today the walker's card and the tower buttons are held back at the edge of the screen. The new box is **not** clamped, flipped or moved inwards. It leaves the picture with its thing.

When a box opens, the camera may glide once so that the thing and its box are visible. It never zooms out for this. After that it never corrects the view by itself. The world must be movable far enough that the box of a thing at its outermost edge can be seen completely.

**What it says**

| Thing | One line | Buttons |
|---|---|---|
| World | how many regions are conquered | Continue · Guide |
| Region | its question, or its next missing step | Train · Attack · More |
| Tower | its state | the existing tower actions, at most two · More |
| Laboratory | building stage n of 10, or what would help first | Go in |
| Person | the question of the story | Listen |
| Path | where it leads and about how long it takes | Go |

- A thin pointer joins the box to its thing. The chosen thing is also marked on the ground, so there is never a doubt what the box is about.
- "More" opens the long content (lists, details, reading) as a full page with one way back. Nothing long goes into the box. An attack or a battle takes the whole stage, as today.
- Only one box is open at a time. Tapping the same thing again, Escape, or the phone's back closes it.
- **A tap is never swallowed.** With a box open, a tap on something else goes directly to that thing.
- A box must stop pointer events only on its own surface. Dragging that starts on the box also moves the world.
- With a mouse, hovering may light up a thing and show its name. It must not show anything that a finger cannot get.

**The same in the laboratory.** In `pages/motion/bench/ui/` the properties of a touched thing (`Properties.tsx`, today in `bn-box`) hang above that thing in the same way: a word, a part, a line. They move with the text or the board when it is scrolled or zoomed. The task circle and the tool circle stay where they are. Use the same component or the same placement code, not a copy.

## 4. Moving through the world

- **Tap a region:** the camera goes in, and its box opens above its centre. If one is already closer than the overview of this region, the camera stays where it is. Tap a sub-region inside it: the same, one level deeper.
- **Tap a neighbouring region:** go there directly.
- **Tap the sea:** one level out, as today. The phone's back does the same.
- **Tap Start:** the box of the whole world.
- **On the island level one sees regions, inside a region its sub-regions, inside the deepest region its towers.** Keep the three focus levels of `rgView.focusLevel`, but let the zoom lead to them as well (next part).

**At the top there is only one circle, at the top left.** The header row (`rg-top`: breadcrumb, situations, layer menu, legend, corner buttons) disappears. The ring of the circle shows the steps of the current region (section 6). A tap opens the **travel book** as a full page:

1. The next step, with its button.
2. The current region and its steps.
3. All regions as a tree. A tap goes there. This replaces the breadcrumb.
4. What one has won: answers, workshops.
5. Layers, legend, colours, graphics, full screen, leaving the map: everything the header offered. **Nothing may get lost.**

The same circle closes the travel book, in the same place.

### Zoom leads into the levels

**The level follows what one is looking at.** Zooming in to a place is the same as going in by tapping.

- When a region fills most of the picture and lies under its middle, it becomes the current region. If one zooms in further, its sub-region follows, down to the deepest region with its towers. Zooming out leads back up in the same way.
- **The camera does not move for this.** Only what is shown and what can be tapped changes. The owner once disliked jumps caused by zooming, so there must be no snapping, no flight and no sudden change of size. Towers grow and shrink softly, as they do today when the level changes.
- Change the level only when the fingers or the wheel have come to rest, not in the middle of the movement. Going in and going out need clearly different limits (for example in at about 60 % of the picture, out below about 40 %), so that it never flickers at a limit. Put these numbers in one place.
- Moving the world sideways into a neighbouring region at the same zoom changes the current region too.
- No box opens by zooming or moving. A box that is open stays open as long as its thing can still be chosen at the new level.
- The ring of the circle at the top left shows the region one is in now.

**What one sees and can hit is what one gets.**

- A tower that stands on the screen large enough to be hit is chosen by one tap, whatever the level says. The level then follows the tower, not the other way round.
- Only when towers are too small to be hit does the tap go to the region.
- **A tap never zooms out.** Choosing a tower keeps the zoom. The camera may only slide a little so that the box can be seen, or go closer if the tower is very small.
- One gets further out only by zooming out, by the sea, by "back", or by choosing a place in the travel book.

While a teacher leads or a run is being played back, their view decides the level as today.

### Finger and mouse

The result of a tap and of a click is always the same. What differs is only how precise the pointer is and how one moves the world. Decide this by the `pointerType` of each event, never by the screen size or the device: a laptop can have a touch screen.

| | Finger (`touch`) | Mouse, trackpad (`mouse`), pen (`pen`) |
|---|---|---|
| Choose a thing | one tap | one click with the left button |
| Move the world | drag with one finger | drag with the left button |
| Zoom | two fingers | wheel or trackpad |
| Turn and tilt | two fingers, as today | right button, as today |
| Before choosing | nothing | hovering lights up the thing and shows its name, nothing more |
| Reach around a thing | larger; the nearest thing wins | small |

- **A tap is not a drag.** A finger always shakes a little: allow it more movement than a mouse before a tap becomes a drag (about 10 px against 4 px), and use the same limit for starting the drag and for recognising the tap, so that no movement falls in between. After a drag or a pinch nothing is chosen when the finger is lifted.
- **A slow tap is a tap.** Today a press longer than 600 ms does nothing. Remove this limit; holding has no meaning of its own.
- **A finger covers what it touches.** This is one reason why the box hangs above the thing. It must not open under the finger, and lifting the finger must never press a button of the box that has just opened.
- **Buttons in the box** are at least 44 x 44 px with 8 px between them, on every device.
- **Two things close together:** if a finger lands between two towers, take the nearest one. The reach of a path stays small for a finger too, and a path never wins over anything else.
- After a touch, browsers send imitated mouse events. They must not cause a hover or a second click.
- Zooming the page by double tap is switched off on the map surface. Two quick taps are simply two taps.

The same rules apply to the box in the laboratory. There, scrolling a text with a finger must not choose a word.

## 5. Paths and borders

**Paths have two states:**

- **Not walked yet:** a brownish trodden path, as if nobody had really used it.
- **Walked:** a paved stone path, solid and light.

"Walked" is what `SceneLane.style === 'walked'` already means: the learner has gone this path. Conquering a tower by attack does not pave a path. A tower conquered without the path keeps its brown path.

- Both must be clearly visible in the region without anything being chosen. Seen from far away the paving may become a plain light stone colour, but brown and stone must still be told apart.
- Where the ground still shows the colours of the groups, paths stay more in the background. Where the ground is green, they show fully.
- On the island level there are no paths, as today.
- Drop the general lean to orange (`PATH_ORANGE` for paths). A chosen path keeps its material and becomes wider, with a light edge.
- The roads to laboratories follow the same two states.
- The station look keeps its own colours but shows the same two states.

**Paths can be tapped only from a tower:**

- Without a chosen tower no path is a target. Not lanes, not story routes, not connectors. The tap goes to the ground, that is, to the region or field under it.
- When a tower is chosen, the map shows the way that leads to it and the paths that go out of it. Everything else steps back.
- Then only the paths **directly connected** with this tower, coming in or going out, can be tapped. This includes a path that reaches it through a fork.
- Even then a tower, a laboratory, a person or a hub under the finger wins over a path. Keep the reach beside the line small.
- A tapped path opens its box. It must not change the layer or the lens, as `pickLane` does today.
- When a teacher picks towers or paths for a class (`p.intercept`), keep that function working. There too, a path never wins over a tower or region.

**Region borders stay, and they are clear:**

- One continuous, clearly visible line on every ground, also when the whole island is conquered and green. Top-level borders are stronger than those of sub-regions.
- No hedges, stones, dashes or other decoration. A clear line is enough.
- Borders are never brown, stone-coloured or orange. Orange belongs only to the frontier of one's own land.
- Change it in both pictures: `m3Shaders.ts` / `m3Ground.ts` and `drawBorders` / `drawRoads` / `drawRoutes` in `rgDraw.ts`.
- Test the difference with numbers as well: compare border, trodden path, paved path and ground in OKLab (`m3Own.ts` has the functions), for the light and dark look, for conquered and unconquered land, and for red-green colour blindness.

## 6. A region is a chapter

Every region has the same steps, always in this order:

1. **The question:** the first part of its story. It ends with something one wants to know.
2. **The towers:** learn what the answer needs, and prove it. This means the region's core towers (`core` in `ranks.ts`).
3. **The laboratory:** find the answer oneself. One laboratory of the region at stage 10.
4. **The answer:** the last part of the story.

- **Grouping is computed.** Stories already find their region through `hubPlanOf`. Use the same rule for laboratories to decide which chapter they belong to, but leave them standing where they stand. `mapHints.regions[].hub.things` still wins for stories.
- **A missing step is left out.** Without a story there are no steps 1 and 4, without a laboratory no step 3. Towers alone are a complete chapter. A story with only one part counts as step 1.
- **The ring of the circle shows exactly the existing steps:** done, now, later.
- **A region is conquered when all its existing steps are done.** Store this moment additively in the learner's values, as the held ranks are stored. It is never taken back. Fading affects only the colour of towers, and a short round brings it back.
- **The same rule on every level.** A region made of regions is conquered when its parts are, plus its own story and laboratory if it has them.
- **New optional key for authors:** `mapHints.regions[].question`, one short sentence. If it is missing, use the question of the region's story, otherwise show no question. Never invent one.

**Conquering a region brings three things. No points, no coins, no badges.**

- **An answer:** the question and the end of the story stand in the travel book.
- **A workshop:** the finished laboratory (section 8, point 2).
- **A way:** the regions that build on it become easier to reach. Their towers already get lower when their foundations stand. Show this once, on the map, at the moment of conquest. Regions whose foundations are still missing are drawn paler, but keep their name and question and can be entered.

Show the three things once, in a box above the centre of the conquered region, then offer the next step.

## 7. The next step

Replace the situations with one pure function that returns exactly one next step, next to `advice.ts`. It takes the first that applies:

1. What the teacher assigned, if the data has it. Say that it comes from the teacher. If there is no such data today, leave this out and tell me. Do not build a backend for it.
2. What was begun and not finished: a story, a path, a laboratory.
3. What is fading: at most once a day, a short round.
4. The next step of the current region (section 6). For the towers: those that can be reached now, foundations first (`trainingOf`).
5. The choice of the next region: two or three regions with their questions. This is the only place where one has to choose.

- **On opening the map** the camera stands at the next step, and its box is open: one sentence that gives the reason, about how long it takes, one button. Use the time estimates that exist.
- The thing of the next step glows and carries the arrow, also when its box is closed.
- When one has wandered off, the first row of the travel book leads back to it.
- After finishing something, the map returns and opens the box of the new next step.
- **For a new person** the arrow to the house stays as it is, and only there. While it is shown, no other box opens by itself. The box of the house offers "Continue" and "Guide".
- A chosen goal, class views, following a teacher and playback keep working. While a teacher leads, no next step opens by itself.

**2026-12-25 (the owner: "clicking on the home base, there should be a short information with 3 possibilities … the home is selecting
on his own what to do"), as built — the house is where the next step is chosen** (details: [WAYS.md](WAYS.md) §5, §6):

- The house's box holds only its choices, at most three tiles in this order: **Learn** (the house's own pick: the best saved way's next
  step, else the next step above while it is learning, else the first tower ready), **Listen** (the first story to hear now),
  **Laboratory** (the first open one; since 2026-12-26 two choices and a button for everything, [WAYS.md](WAYS.md) §6). No sentence, no rows; a kind with nothing to offer is left out; one tap leads there (W1).
- Nothing opens by itself any more (this replaces "on opening … its box is open" and "after finishing something … opens the box of the
  new next step"): the house blinks red while no way runs, a running way's step blinks instead (W8). The invitation stands at the house.
- Whenever the house is out of the picture, an arrow at the edge points to it; a tap brings it back with its choices open.
- The saved ways, the world's repetition and the house's own rows moved to the travel book's „Next" section; "Something else" and
  "Guide" left the house (the map itself; „?").
- Learning a region („Kennenlernen") means all of its towers, not the next rank's (`wholeOf`).

**2026-12-25, second look (the owner: "when I have clicked a tower or a path, then the name … should be displayed … I'm not sure
whether the red blinking of the selected thing is implemented … accept this way … after that, it's available. In the start … the three
parts, one under the other"), as built** (details: [WAYS.md](WAYS.md) §2, §3, §5, §6):

- A step picked in the strip names itself: kind and full name above its buttons (wrapping, never cut), and its name held on the map at
  the tower or the middle of the path.
- The picked step is what blinks. Only the red core blinks, 60 % ↔ 100 %; its dark edge and a thinner white halo stay, so it reads
  red in every phase (before, the whole trace went down to 25 % and read white).
- „Zapisz" became „Przyjmij tę drogę" / „Accept this way" / „Diesen Weg übernehmen", by the way and by a picked step. An accepted way
  leads the house's Learn („Your way: <goal> · next: <step>"), up to two more stand as rows under it; with none, the house picks as before.
- The house's parts stand one under the other at full width, each with its whole text and no tooltip, also at 360 px.

**What fits now glows, what is still hard is paler, what is done looks done.** Paler never means locked:

- Towers and laboratories can always be entered. If something is missing, the box says in one line what would help first.
- If a laboratory begins with entry questions, right answers there count as evidence for their towers, as far as the evidence rules allow it.
- The beginning of a story is open to everybody.

## 8. Three separate points

Build each of these behind its own small, clearly named function, so that it can be changed later without touching the rest.

1. **The ending of a region's story waits.** The last part of a story that has several parts opens when steps 2 and 3 of its region are done. Until then its row is visible and says what it is waiting for. This is the only thing in the world that waits. It applies only to the story that forms the chapter of a region.
2. **A finished laboratory becomes a free workshop.** At stage 10 it opens the same workbench with its objects and tools, without tasks and without recording evidence. The solved tasks can still be looked at.
3. **Ranks are shown only in the travel book.** They stay computed as today. On the map only the steps are shown.

## 9. How to work

- Never commit, push or deploy. Never write to a production database. Do not touch `docs/`.
- Follow `CLAUDE.md`: every text in English, German and Polish through the locale files. Run `npm run app:i18n`, `npm run app:style` and `npm run app:check`.
- Remove what this order replaces. No second panel system, no hidden old header.
- Update the `app-wm-*` checks to the new behaviour. Do not weaken a check only to make it pass.
- Keep the performance of the map: no React state per frame, no idle frames, no slower first picture.
- Respect reduced motion, the keyboard and screen readers. Every thing that can be tapped can be reached and opened without a pointer.
- Both pictures (3D and simple 2D), light and dark, get everything.

**Check in a real browser** at 390 × 844 with touch and at 1280 × 800 with a mouse, in 3D and in 2D:

1. Open as a new person: only the arrow to the house. One tap opens the box of the world.
2. Open as a learner in the middle of a region: exactly one box, at the next step.
3. Tap a region, then a sub-region, then a tower: one tap each, each box above the right thing.
4. Push the world: the box moves with its thing and leaves the picture with it. Nothing sticks to an edge.
5. A walking person: the box stays above the head while the person walks and while the world is pushed.
6. Zoom in by hand from the whole island to one tower, without a tap: the levels follow softly, the camera never moves by itself. Tap the tower: its box opens and the zoom stays the same. Zoom slowly to and fro around a limit: nothing flickers.
7. Tap twenty points that lie exactly on paths, without a chosen tower: never a path, always the region or field.
8. Choose a tower: only its own paths answer.
9. An island that is completely conquered: region borders, trodden paths and paved paths are clearly different.
10. A world without stories, one without laboratories, one without `mapHints`, and one with three nested levels: the steps are right and nothing is empty.
11. Conquer a region: the three things appear once, and the state survives a reload and later fading.
12. Everything that the old header and the old panels offered can still be found.
13. Finger and mouse in the same session, on a wide screen with touch: both follow the table in section 4. Slow taps, shaky taps, a pinch that ends with one finger, and a drag that starts on a box all behave as described.
14. Class view, picking for a class, following a teacher and playback still work.

## 10. Documentation

Update `documentation/world-map/map-decisions.md`, `documentation/cogita-world-concept.md`, the story and laboratory documents where they are affected, the guide `templates/cogita/weltkarte-AI.md`, and the import format for the new key. Record that these older decisions are replaced:

- the one panel of the map at the edge (`MapSheet`, round 8)
- the first tap shows, the second tap acts
- pinch and wheel never change the focus level, and detail follows the level alone (rounds 3 and 4); the reason behind it, no jumps, stays valid
- paths lean to orange (2026-12-20)
- up to three situations behind a chip
- "a story is never locked" (2026-12-20), only for the case in section 8, point 1

## 11. Report

Write the report in simple German. Say first what works now. Then name what you checked, what you could not check, where you deviated from this order and why, and which questions are left for me. Add screenshots of the phone and the computer for: opening the map, a region, a tower with its paths, a completely conquered island, the travel book.
