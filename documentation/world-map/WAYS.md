# The guided way: the strip, a picked step, saved ways (2026-12-25)

What the owner asked for, in their words: "if there's space on the left hand, then it should start at the left hand … every time I'm
clicking here on the parts, there should be a path that is proposing to learn it in this way. And then I can select whether I want to go
with it or skip … I must really see the selected path or the selected tower … I can select that I want to save it in my home. And then
the home is like the place where the arrow is showing me, here you have something to do … he is selecting what will be the best thing
to go with, a repetition or something else … on the home, show me all the paths that I had selected, and then I can see how they are
built."

## 1. The strip starts at the left

The way's chain in the strip under the map (`WorldWay.tsx` `NextView` with `card`) used to have half the strip as padding on each
side, so its first step stood in the middle. Now:

- the chain starts at the left (`worldmap.css` `.cg-wm-parts.is-centre`);
- the strip is as wide as the map on every screen (`.rg-under > .cg-wm-waycard`), so it does not grow or shrink as steps are done;
- only a chain longer than the strip scrolls. The current step is then put in the middle where that is possible (the scroll effect in
  `WayChain`); at the beginning of a way that means no scroll at all;
- the buttons above a step stay inside the strip. Their place is clamped between „≡" and „Zakończ", with the tip pointing at the step.
  On a narrow map the „Save" button shows only its house; its word stays in `title` and the accessible name.

## 2. A picked step is shown on the map

Pressing a step in the strip picks it. Its buttons stand above it: **go here**, **skip**, **save** and ×. The map shows the step
(`MapView` prop `wayPick`, built in `WorldLandscape`):

| what | how |
|------|-----|
| its tower | ringed on the ground (`layer.mark`) and drawn as a chosen tower: its foundation lit, the rest paler (`layer.chain`, `layer.dimmed` from `chainMarkOf`). Where no road of the way leads there, the way along the foundation lies on the ground, as for a chosen tower |
| a travel step | its section is the chosen path (`layer.chosenPath`), with the tower it leads to ringed |
| the way up to it | the way's roads up to the last one the steps before it need, as the shown way with the gold edge (`wmWays.wayUpTo`) |
| the camera | flies to the tower and what it stands on directly and is not yet held. The flight is rule **W1**, and it fits into the free part above the strip (the inset of `.rg-under`). The region focus moves to the step's region, so the 3D map draws its roads |
| what steps aside | no box is open; the invitation pill waits while the step is picked |
| what blinks | the picked step, in red (§5) |

Letting go (×, Escape, or one of its buttons) takes the marks away; the camera stays where it is. Escape gives the focus back to
the step. A pick by keyboard puts the focus on the first button above it.

## 3. Saved ways

**What is saved.** A way's target, the forks chosen in it and its skipped steps (`wmWays.ts` `SavedWay`). Its plan is computed again
from the learner's state every time, so a saved way never goes stale: what is done disappears from it.

**Where it is kept.** In the learner's progress, as one place per view: flow `ways:<view>`, field `ways = { v: 1, list }`
(`learn.ts` `FlowPosition.ways`). It is synced and sealed like the view's goal (`landscape:<view>`), and the younger list counts. There
is no backend change. Only a learner saves ways. At most 12 are kept; past that, the one used longest ago goes. The running way itself
(`wmNav.ts`) stays in the tab's session as before. When a saved target's running way changes (a fork, a skip), its saved copy follows.

**Save.** The strip's „Save" button (`data-world-way-home`) is a toggle. Pressed means the running way is kept as it is now, and
pressing it again takes the way out.

**The list.** The travel book's first section („Next") lists the saved ways (`HomeWays`): the target, the steps left (or "reached"),
and the best one marked „now". A row opens to show how its way is built (its chain), with **Go this way** and **Remove**; meanwhile the
map takes that way's target with its foundation. **Go this way** closes the book. (Until 2026-12-25 the list stood in the house's box.)
While a way runs, the strip's house button lists them too.

**The house** (2026-12-25, §6) takes the best next thing among the saved ways as its **Learn** choice; a tap starts that step. Only
a teacher's task comes before them. The invitation („Tutaj: …", `nextKey` = `start`) stands at the house and says „your way goes
on". With no saved way, Learn is the map's own next step.

### The rule for the best next thing (`wmWays.bestWayNext`)

Among the saved ways that are not reached, the first rule that applies:

1. **A repetition first.** If a way's next step is a review, that review wins. Among several, the one with the most cards wins, then the
   way used last. A review is what the next step stands on and what no longer sits.
2. **Else go on.** Take the next step of the way used last, meaning the one opened, gone or saved most recently.

Why: what is known fades and a review is short. Going on where one was last keeps one way at a time.

## 4. A region learned whole (2026-12-25)

The owner: "selecting to conquer to learn a whole region should give me such a path where really all of the towers are known after
that. Not only one of the tower, the first of the tower, but the whole region."

- „Kennenlernen" of a region (its box, the travel book, the house's Learn when the next step is a whole region) takes
  `model/advice.ts` `wholeOf`: every unconquered tower of the region and its sub-regions that has questions, foundation first (depth,
  then the world's order). `trainingOf` (the towers up to the next rank) stays for the rank's chapter step.
- `PlayHost.onTrain(towers)` with more than one tower leads ONE way: its target is the last (deepest) tower, `NavSession.all` the whole
  list. `wmPlan.plan(…, { all })` puts every tower of `all` with what it stands on into the queue and conquers each of them (not only
  passable); conquered ones drop out. `all` is kept with the running way (`keptNav`) and the saved one (`SavedWay.all`).
- The region's „Herausfordern" already walked every open tower of the region and its sub-regions (`model/challenge.ts` `stagesOf`).

## 5. The one next step blinks (W8, 2026-12-25)

The owner: "the highlighting of the path or the tower, that is one step, should be more clear. So it should be, for example, a blinking
red." One thing blinks red at a time: the step picked in the strip, else the running way's next step (`MapView` prop `wayStep`,
`wmWays.stepThing` of `tt.upcoming[0]`) — a travel step its path along the ground, any other step a ring at its tower's foot. With no
way running, the house blinks (not while its own box is open). The red core (`#ff1a2e`) has a dark edge and a white halo round it (red/edge and edge/halo
≥ 4:1; the edge or the halo reads ≥ 3:1 on land, sand, water, trees and floor in every light).

It is a page element (`.rg-blink`, an SVG over the map). The picture writes the outline into it after every drawn frame
(`MapTrace`, `boxAnchor.ts` `writeTrace`: the 3D map from the lane's ribbon, the simple map from the lane with its rims); the blink is
CSS (`.mo-glow`, 0.6 s each way, 25 % ↔ 100 %). So the map draws no frame while it blinks. With Animacje „reduced" or „off" it is steady
red. The soft glow on the ground (`layer.next`) is gone.

## 6. The house is three choices (2026-12-25)

The owner: "clicking on the home base, there should be a short information with 3 possibilities … the home is selecting on his own
what to do." The house's box holds at most three tiles, always in this order, and nothing else:

| choice | what the house picks | a tap |
|--------|----------------------|-------|
| **Learn** | the best saved way's next step; else the map's next step while it is learning: a teacher's tower, the arena repetition of a fading region („Repeat"), a chapter's tower, or its whole region; else the first tower ready (foundation first) | glides there (W1) and starts it as „Continue" did (the tower's first way, the whole region's way, the arena) |
| **Listen** | the next step's story; else a begun story; else the first one to hear now (not finished, not closed, nobody asking first, its ending not waiting) | the story (a person with a lock asks first) |
| **Laboratory** | the next step's lab; else a begun one; else the first open one | the lab |

A kind with nothing to offer is left out; the one the map's next step is about is filled. All done: „Hear again" and „Workshop". A
guest keeps the one line. Nothing opens by itself any more: on opening and after something finished, the house (or the way's step) only
blinks, and the invitation, the edge arrow (`HomeEdge`: shown whenever the house is out of the free part of the map; 44 px, a real
button) and „Next step" open the house.

Where the house's old rows went: the saved ways, the world's „Repeat in the arena" and the house's own rows (roads from it, a review)
stand in the travel book's „Next" section; the repetition of a region or a tower stays in their boxes; „something else" is the map itself
(any tower, story or lab), „I know this already" is a region's „Herausfordern" (its box, the travel book); the guide is behind „?".

## 7. Files and checks

- `worldmap/wmWays.ts`: pure; saved ways, the rule, the way up to a step, where a step is.
- `worldmap/useWays.tsx`: the host's part. It holds the plans of the saved ways, the best next thing, the house's list, the invitation
  and „Save".
- `worldmap/WorldWay.tsx`: the strip's pick and its buttons, `HomeButton`, `HomeWays`.
- `worldmap/regions/MapView.tsx`: `wayPick`, `ways`, `wayStep` (marks, camera, the house's choices, invitation, the red trace, the
  book's list); `HouseArrow.tsx` `HomeEdge`; `boxAnchor.ts` `MapTrace` (written by `Map3D` and `WorldPillars`).
- `worldmap/model/advice.ts` `wholeOf`, `worldmap/wmPlan.ts` `all`.
- `worldmap/WorldLandscape.tsx`: the glue.
- `learn.ts`: `FlowPosition.ways`.
- `worldmap.css`: the styles.
- Words: `cogitaWorld.way.home*`, `nextReview`, `nextStep`, `cogitaRegions.invite.way`, `cogitaRegions.home.*`.
- `scripts/app-wm-ways-check.mjs`: the pure rule and storage, plus a real browser on the harness page `scripts/harness/way.tsx`
  (1280×800 mouse, 390×844 and 360×640 touch):
  - the strip starts left; a later current step stands centred; a short way does not scroll;
  - a picked step is ringed, framed above the strip and pointed at, and Escape lets go of it;
  - the house's Learn follows the best way; the travel book lists the ways and shows how each is built; remove and save work.
- `scripts/app-wm-home-check.mjs`: `wholeOf`, the planner with `all`, `all` kept, the red's contrast; in a real browser the house's
  choices and where each leads (also by Enter), the blink (W8, no frame of the map, steady with „reduced"/„off", the way's step instead
  of the house), the edge arrow, a region's „Kennenlernen" = all its open towers.
