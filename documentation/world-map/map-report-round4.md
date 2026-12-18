# World map — report, round 4: focus levels, growing towers, badges, one route kind

Historical: written while the map was a test view next to the classic map; since 2026-12-18 it is the only map (see ../world-model-and-scenes-report.md).

Display-only, behind ☰ → "Widok: klasyczny / regiony (test)", stored nowhere. The classic map renders byte-identical
before and after (pixel proof, plain and with a chosen tower). Learner data is unchanged. One new optional hint
form exists (below). The island, fixed positions, camera-only moves and the layout cache are kept from round 3.

## What changed

**Three focus levels.**
- The level comes from the focused region, not from the zoom:
  - 0 = island;
  - 1 = a region whose parts are regions;
  - 2 = a region whose parts are towers.
- Pinch and wheel only move the camera. What is drawn and what can be tapped follows the level.
- Deeper nesting works the same way; a top region without sub-regions goes straight from the island to towers.

What each level shows:

- **Level 0 – island**
  - Shown: regions with tint, name and badge; Start; one connector per pair of neighbouring regions.
  - Towers: flat stubs without names.
  - Not shown: roads, junctions, tunnels, signposts, routes.
  - Tappable: only regions.
- **Level 1 – a region**
  - Camera eases in; neighbouring regions are dimmed.
  - Sub-regions get a name and a badge.
  - The region's towers grow to medium, staggered; at most 5 tower names (next, fading, goal, chosen).
  - Labs, signposts and route starts are flat symbols; stories and lessons are one thin line each.
  - Tappable: sub-regions and symbols. Towers and roads are not.
- **Level 2 – a sub-region**
  - Its towers are full height, with the classic discs and short names. Sibling towers are medium and dimmed.
  - The roads of this region and those leaving it appear. Help loops appear only for the chosen tower.
  - Labs are low 3D buildings.
  - Tappable: towers, roads, symbols.

**Back, breadcrumb and tapping the sea** step out the same way, and the heights animate back.

**Height animation.** One eased value per tower: 420 ms, a 3 ms stagger running outward from the focus, at most
160 ms of stagger in total. Reduced motion makes it instant.

**Badges** on regions at level 0 and on sub-regions at level 1.
- A 72 px three-part bar: opanowane / odkryte / nieodkryte. The shares always sum to 100 % (largest-remainder split).
- Below it: the conquered %, then situation symbols when they apply — fading count, labs (red when one is closed),
  routes, question paths, stage share.
- The territory fill follows the conquered share.
- When a share changes, the numbers count up over 600 ms and a rising conquered share pulses the outline once.
- A name and its badge are placed as one box, clear of other names and badges, symbols, connectors and Start. If
  there is no room, the badge shrinks to compact (bar and conquered %), then is dropped while the name stays.

**Badge card.** Tap or hover a badge. The card describes the region in words: conquered of all, fading towers, labs
and what they lack, stories and lessons passing through. It ends with one action wired to an existing function: "Odbij
blaknące", else "Sprawdź region", else "Wejdź". If a badge had no room, the region panel has "Region w słowach".

**Flat icon set.** House = lab, signpost = question path, flag = episode start, board = lesson start.

**Lessons and episodes are one route kind** in the view.
- A class session is read as an episode whose parts are its items. The stored documents are unchanged.
- Region panel: "Lekcje i odcinki" lists every route through the region. A writer can mark one "dzisiejsza lekcja";
  this is held in memory only and draws that route strongly.
- Route panel: leading question, parts, progress, missing required towers, and two buttons:
  - "Zagraj sam": the episode, or the lesson in self mode.
  - "Prowadź lekcję": the lesson's own class flow, or the first session that plays this episode. Disabled with a
    note if there is none.

## New optional hint form

`mapHints.stories[].of` may now name a class session as well as an episode:

```json
{"settings": {"mapHints": {"stories": [
  {"of": "@zajecia-roztwory", "question": "Dlaczego…?", "colour": "#2e86c1", "start": "edge",
   "required": ["@a"], "taught": ["@b"]}
]}}}
```

A wrong kind is reported as "… is not a route (an episode or a class session)". Documented in guide-world-map §11.1
and §11.3 and in the knowledge-base format (en/de/pl).

## Decision log

`documentation/world-map/map-decisions.md`, "Round 4", items 1–15, each with the rejected alternative. The main
ones:
- **Detail follows the focus level, not the zoom.** Mid-pinch at the overview, nothing finer than a region reacts.
- **Nesting:** any region with sub-regions behaves as level 1, any region of towers as level 2.
- **Lessons and episodes are unified in the view only.** The document kinds are not merged.
- **A lesson's anchor is now a gate at its first tower** instead of a building. The island hash changes once for
  bases with lessons.
- **The camera glide stays 700 ms.** It is shared with the classic map, which is untouched. The new animations run
  420–700 ms.
- **Badges draw with halos instead of an opaque card,** which hid towers.
- **Badge layout is compact,** with name and badge placed as one box. The wide one-row badge was rejected.

## Checklist and how each item was verified

| Item | How it was verified |
|---|---|
| Level 0: towers flat, no roads/tunnels/signposts/routes, only regions tappable | Test: all heights flat, no lanes, junctions, symbols, routes or roads, no tappable towers or roads, no tower names; every top region named with a badge. |
| Tap region: camera in, towers grow to medium, sub-region names and badges | Test: the region's towers medium and the rest flat, sub-regions with badges, symbols flat and tappable, ≤ 5 names. |
| Tap sub-region: full towers with classic discs and names, roads | Test: its towers full, siblings medium, roads shown and touching the region, only its towers tappable, labs as low buildings. |
| Back reverses each step | Test: heights follow the focus both ways; breadcrumb and back step one level up. |
| Badges sum to 100 %, situation symbols, card in words with one action | Test: the three shares sum to 100 on 5 layers and the conquered share matches the towers. The card, rendered statically, has words, sums to 100 and has exactly 1 action. |
| Symbols flat at levels 0–1, never hiding towers or labels | Collision test over 18 cameras (level 0 and every level-1 region at three zooms): 0 overlaps between names, badges, symbols, connectors and Start. 81 badges placed, 0 compact, 1 dropped with its name kept. |
| Lessons and stories are one route kind, pickable from the region panel | Test: a lesson becomes a route, a hint naming it applies, the lesson panel equals the story panel, and the region panel lists it with the "today" toggle. |
| Positions identical at every level and selection | Test over 18 selections: anchors, borders, symbols, connectors and roads all identical; tower positions identical. |
| Smooth for ~250 and ~600 towers | Grow animation 0.023 ms per frame at 250 towers and 0.048 ms at 600. Region overlay about 0.09 ms per frame. Island build 50 ms and 153 ms, once per input. |

Other checks:
- Type check clean; translations pass with 1 hard-coded text, as before.
- Tests: `app-wm-regions-view-check` 150/0, `app-wm-regions-layers-check` 47/0, import registry and JSON 17/17.
- Failures that predate this work: good-world I1, wm-guide MCP text, wm-presentation globalAlpha, style font-size
  13 > 12.
- Synthetic renders of levels 0, 1 and 2, the badge card and the panels were checked by eye.

## Not finished

- **The grow animation** was checked by cost and static renders only, not filmed live.
- **Story checks** (tower in two role lists, side knowledge that is needed) run for episodes only, not lessons.
- **The badge card** has no length cap, so it gets long in a region with many labs.
- **Not tried on a real phone or a real world.**
- **API deploy:** needed for the MCP guides and the server's import check to accept the new `of` form.

## Where to look first

Chemia → ☰ → regiony (test):
1. Tap a top region, then a sub-region, then go back, and watch the towers grow and shrink.
2. Tap a badge to see the card and its action.
3. Tap the last breadcrumb to open the region panel, then look at "Lekcje i odcinki" and "dzisiejsza lekcja".
4. Open an episode or lesson: "Zagraj sam" and "Prowadź lekcję".
