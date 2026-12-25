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
| what steps aside | no box is open; the invitation pill and the next thing's light wait while the step is picked |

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

**The house.** Its box lists the saved ways (`HomeWays`): the target, the steps left (or "reached"), and the best one marked „now". A
row opens to show how its way is built (its chain), with **Go this way** and **Remove**. Meanwhile the map draws that way's target with
its foundation, and the box shows only that way, so it still fits above the house. When saved ways exist, the house's line says what
the best next thing is, and **Continue** starts it.

**The invitation** („Tutaj: …", `nextKey`) takes its step from the saved ways (`useWays`). Only a teacher's task comes before them. A
tap opens that way in the strip with the step picked. With no saved way, everything is as before.

### The rule for the best next thing (`wmWays.bestWayNext`)

Among the saved ways that are not reached, the first rule that applies:

1. **A repetition first.** If a way's next step is a review, that review wins. Among several, the one with the most cards wins, then the
   way used last. A review is what the next step stands on and what no longer sits.
2. **Else go on.** Take the next step of the way used last, meaning the one opened, gone or saved most recently.

Why: what is known fades and a review is short. Going on where one was last keeps one way at a time.

## 4. Files and checks

- `worldmap/wmWays.ts`: pure; saved ways, the rule, the way up to a step, where a step is.
- `worldmap/useWays.tsx`: the host's part. It holds the plans of the saved ways, the best next thing, the house's list, the invitation
  and „Save".
- `worldmap/WorldWay.tsx`: the strip's pick and its buttons, `HomeButton`, `HomeWays`.
- `worldmap/regions/MapView.tsx`: `wayPick` and `ways` (marks, camera, house box, invitation).
- `worldmap/WorldLandscape.tsx`: the glue.
- `learn.ts`: `FlowPosition.ways`.
- `worldmap.css`: the styles.
- Words: `cogitaWorld.way.home*`, `nextReview`, `nextStep`, `cogitaRegions.invite.way`.
- `scripts/app-wm-ways-check.mjs`: the pure rule and storage, plus a real browser on the harness page `scripts/harness/way.tsx`
  (1280×800 mouse, 390×844 and 360×640 touch):
  - the strip starts left; a later current step stands centred; a short way does not scroll;
  - a picked step is ringed, framed above the strip and pointed at, and Escape lets go of it;
  - the house lists the ways and shows how each is built, and the box fits;
  - the invitation follows the best way; remove and save work.
