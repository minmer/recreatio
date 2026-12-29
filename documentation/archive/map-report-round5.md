# World map — report, round 5: terrain of effort, helpers, real growth, self-explaining map

Historical: written while the map was a test view next to the classic map; since 2026-12-18 it is the only map (see ../world-model-and-scenes-report.md).

Still display-only, behind ☰ → "Widok: klasyczny / regiony (test)", and stored nowhere:
- The classic map renders byte-identical before and after. This was proved again by comparing pixels, both plain and with a chosen tower.
- Learner data is unchanged.
- There are **no new `mapHints` keys**.
- The island, territories, badges, flat towers that grow, labs, signposts, Start, fixed positions and the layout cache are kept.

The decision log is in [map-decisions.md](../world-map/map-decisions.md), section "Round 5". Each decision there names the alternative it replaced.

## What changed

**Hover = one line; click = panel.**
- Pointing at a region, sub-region, tower, lab, signpost, route, connector or Start shows one line of at most 60 characters. Examples:
  - "Kwasy i zasady…: duża bitwa, ok. 91 pytań · ok. 70 min"
  - "Związki nieorganiczne: 0/120 · 11 gotowych do ataku"
  - "33 wymagania prowadzą: Związki… → Budowa materii…"
- The line has no ✕ and no button. It sits beside the thing it explains, never over it, and it goes away when the pointer leaves.
- A click opens the existing panel.
- With a finger, the first tap shows the line and a second tap on the same thing acts.
- Connector and Start lines only explain; they have no panel.
- The round-4 badge card is gone. Its words, shares and single action are now in the region panel.

**Real growth, disc by disc.**
- Every change of height animates from the height drawn at that moment: focus, unfocus, level, conquest, learner state.
- Each disc passed (missing prerequisites) eases in on its own, then the shaft rises.
- Each tower takes 300–600 ms. The towers are staggered in one wave of at most 480 ms (2–24 ms each).
- Heights and discs are exactly the classic ones.
- With reduced motion, changed towers fade in over 320 ms instead.

**Selecting a tower: its helpers come.**
- The tower, its whole foundation and its direct dependants stay; everything else fades.
- Helper figures walk the prerequisite links to the tower's foot:
  - full = conquered;
  - half = begun;
  - hollow = untouched.
- At most 36 figures are drawn; when there are more, each figure stands for several and is labelled "×N".
- Lab defenders use the same figure.
- The battle size appears in the hover line and in the tower panel. Example: "duża bitwa: ok. 1009 pytań, ok. 10 godz. Albo najpierw 3 mniejsze wieże pod spodem." The panel also says who helps: "Pod spodem: 0 zdobyte · 64 zaczęte · 26 nietknięte."

**Roads and the whole way.**
- Roads are very faint at levels 1–2 (1 px, no chevrons) but can still be tapped.
- While a tower is chosen, the whole way to it is always drawn as one clear line, like the classic yellow one:
  - it starts from Start, or from the known tower it rests on;
  - it uses the planned road lanes when roads lead there;
  - otherwise it runs through the deepest unconquered foundation.
- "Pokaż całą drogę" in the tower panel moves the camera out to fit the whole way, across regions.

**Terrain of effort.**
- Hiking-map relief: one hill per tower, computed from the same classic heights against a fixed reference, with hillshade, a brown tint and contour lines.
- It is painted into the ground once per learner state (3.6 ms for 250 towers).
- At the island you see mountains; zoomed in, the towers stand on them.
- Towers that can be attacked now have a bright dot at their foot. Badges and region lines count "N gotowe do ataku".

**Self-explaining map.**
- Region connectors are soft bands whose width grows with the number of requirements, each with a chevron and a hover line.
- Every route has a start pennant in its colour (from `mapHints.stories[].colour`), unless a harbour or gate already marks its start. Its line gives the leading question or the name.
- The grey arrows (air and gate arcs) are no longer drawn in this view.
- A "?" button opens a legend of the symbols in use. The legend also opens by itself once per page load, closes after 7 s, and stays open if tapped. Nothing is written for this.

**Labs and stories.**
- A lab is a fortress:
  - closed: its door is in the warning colour, and its line counts the seals (missing towers);
  - open, or mastered;
  - at level 2 its towers stand in front as defenders.
- Stories stay routes; their stations are the helpers to be freed.

**Files.**
- New: `regions/rgEffort.ts`, holding only calculations: relief, chain, one way, helpers, battle, one line, growth.
- Changed:
  - `rgDraw.ts`: figure, chain, helpers, relief painting, bands, pennants, faint roads, ready dot, lab states.
  - `rgView.ts`: chain mark, attackable towers, faint roads, route signs.
  - `WorldPillars.tsx`: the regions branch only; the code for the classic map (no regions layer) is untouched.
  - `RegionsView.tsx`, `regions.css`, `WorldLandscape.tsx` (passes the questions' `time`).
  - Locales en/de/pl.
- The import-check bundle (`backend/Api/Library/ImportCheck.js` and its locales) was regenerated because it carries the texts.

## Checklist — how each item was verified

| Item | Verified by |
|---|---|
| One-line hover that disappears; click opens the panel | Browser driver (headless Edge over the DevTools protocol, synthetic 180-tower world):<br>• Island: region and connector lines, ≤ 60 characters; the line is gone after the pointer leaves.<br>• Tower lines show size, questions and minutes; a click opens the tower panel and clears the line.<br>• Touch: tap 1 shows the line, tap 2 enters the region.<br>Test: region, tower, connector and Start lines render, each ≤ 60 characters, with no button. |
| Towers grow and shrink visibly, discs first, matching classic heights | Frame-by-frame sampling of a 19-disc tower: 151.5 → 2.6 over ~600 ms, discs counting 19 → 0, no jump at the end.<br>Tests:<br>• growth starts and ends exactly and never goes back;<br>• whole discs at their edges;<br>• no step within one disc;<br>• 300–600 ms;<br>• heights and discs equal the classic scene (round-3 test still green).<br>Reduced motion: heights jump straight to the target (sampled); the fade itself was not checked visually. |
| Selecting a tower shows the whole chain and dependants, with helper dots by state | Test: chain mark links = foundation + dependants; one way; ≤ 36 helpers; counts = foundation; tower and foundation not faded.<br>Browser: deep tower p179 → helpers 0 full / 64 half / 26 hollow, gathered at the foot (screenshot). |
| Battle size in the line and the panel | Tests on the numbers and on the panel attributes (`data-rg-battle*`). Browser: line and panel texts shown above. |
| Faint roads; "Pokaż całą drogę" shows the full way | Test: faint at levels 1–2, not at the island.<br>Test: the whole way is ONE line, from Start or from what is known.<br>Browser: after the button the camera fits Start → tower and one orange line is drawn. |
| Relief per tower at region level; ready dots and a count in the badge | Tests:<br>• each hill as high as its tower's classic height;<br>• flat where nothing is missing;<br>• stable key;<br>• the layer marks exactly the ready towers.<br>Screenshots at levels 0, 1 and 2. |
| Every line and symbol has a hover line and a legend entry | Hover probes in the browser cover regions, towers, labs, routes, connectors, Start and roads.<br>Test: the legend opens, every row has text, and the new rows (discs, ready, connector band) are listed.<br>Browser: the legend opens by itself and is closed again after 8 s. |
| Positions never change | Test over 18+ selections (unchanged from round 4, still green). |
| Smooth on a phone with ~250 and ~600 towers | Browser at **4× CPU slowdown**, drawing time per frame (median / 95th percentile):<br>• 250 towers: 8.3 / 22.8 ms entering a region; 5.0 / 9.4 ms leaving it.<br>• 600 towers: 10.4 / 12.3 ms and 8.7 / 13.7 ms.<br>Median time between frames: 17 ms.<br>Node tests: growth heights 0.05 ms (250) and 0.09 ms (600) per frame; relief 3.6 ms once. |

**Checks run:**
- `tsc` is clean.
- `app-wm-regions-view-check`: 168/168.
- `app-wm-regions-layers-check`: 47/47.
- `npm run app:i18n`: 27,520 keys × 3, hard-coded text 1 (the allowed one).
- `check.mjs` on wm, worldmap, regions, import-registry, json, good-world and landscape: 33 of 36 pass after regenerating the import-check bundle.

The 3 failures predate this work, as noted in round 4:
- good-world I1;
- the MCP text of the world-map guide;
- wm-presentation "no globalAlpha below 1", caused by the classic ghost drawing at `WorldPillars.tsx:572`, which this round did not touch.

## New optional mapHints keys

None. Route colours still come from `mapHints.stories[].colour`.

## Not finished / limits

- **Helpers walk the prerequisite links, not the drawn roads.** They follow the roads only where the planned route uses them.
- **Stagger floor of 2 ms per tower.** A change of 600 towers is a wave of about 1.2 s rather than 0.48 s.
- **Reduced-motion fade** was confirmed by sampled heights, not by looking at it.
- **Lab seals** are a count in the hover line; no seal symbols are drawn on the fortress.
- **Synthetic worlds only** (180/250/600 towers). Testing used headless Edge with CPU slowdown. A real phone and Firefox were not tried.
- **The AI guide (`weltkarte-AI.md`) was not extended.** There are no new keys, and the guide already exceeds its one-part size (a failure that predates this work).
- **API deploy is still pending.** It is needed for the regenerated ImportCheck.js and its locales, and the earlier guides and MCP wording. No migration is involved.

## What to look at first

1. On Chemia, choose a tall tower and watch three things: the helpers walking in, the single orange way, and "Pokaż całą drogę".
2. Hover across the island: each line should be short, sit beside its target and vanish when the pointer leaves. On a phone: tap once to see the line, tap again to act.
3. Go island → region → sub-region and back: the discs should step in and out, and the relief should turn into towers.
4. The legend "?": check whether every symbol you see is listed and whether the wording is right.
