# Orbis as a trading town

What is taken over from the earlier Cogita world, what is new around it, and how it should look.
Read on main `a9bf8a7e0` (1 January 2027). Paths are relative to `frontend/src/app/`. `old/` means `cogita/worldmap/`.

## 1. The picture in one paragraph

Every tower is a house. Whoever can answer its questions has built it, and its guardian moves in. Houses stand beside what they build on. Lanes run together towards a market in the middle of each region. Regions lie side by side without gaps, so that finished quarters grow into one town. A town with much knowledge is full of light and people; a neglected quarter becomes quiet. The style is a settlers' trading town (Hanseatic: timber, brick, gables, warehouses). Not a modern city, no castles, no walls.

`orbis-town-sketch.html` shows the mood: houses, windows, market, scaffold, evening light, opening of regions by size. **Three things in it are not wanted:** the houses stand in circles round the market, the quarters are far apart, and roads get wider through learning. Where the sketch and this file differ, this file wins. Take no code from it without need; it is a throwaway.

## 2. Rules that decide everything

1. **Success belongs to the house, never to the road.** It does not matter how somebody came to know something, only that they can answer. Roads show what belongs together and look the same for every learner.
2. **A house never moves.** Places are stored, as today. Somebody who remembers a house on the left finds it on the left.
3. **No invented meaning.** Everything one sees comes from data that Orbis has: needs, height, groups, how well they are known, won or not.
4. **Nobody is punished.** A forgotten quarter is quiet, not ruined.
5. **Size on the screen decides what is shown, never the number of the level.** One continent may have 3 levels, another 7.

## 3. Take over from the earlier world

**As much as possible.** I like how the earlier world looks, and the land around the town should look like it: the mountains and ridges, the cliffs at the coast, rivers and sea, woods and grass, the haze in the distance, the light of the hour. The landscape of Orbis today (flat, pale discs) is replaced by it. Only what stands on the land becomes new: houses, lanes, markets, people.

So the rule is: take it over unless there is a reason against it, and name the reason. Before you build, go through the old map once and list what you take as it is, what you adapt and what you leave. Put the earlier world and the new one side by side in pictures, same light, same distance: the land must be recognised.

Copy the code where it is neutral. Copy, do not import: the old world stays as it is and Orbis must not depend on it. The old land is computed for a whole island at once; here it is made only for the land in sight, coarser far away, and the pieces must meet without a step.

| What | Where | How to use it |
|---|---|---|
| How towers find their place | `old/regions/rgPlace.ts` | Free spots scattered without rows; towers in the order of their needs; each takes the free spot nearest to what it needs and to its neighbours across the border; then a short settling with springs. Spots nobody takes stay as gardens. |
| Sets | `old/regions/rgPlace.ts` ("sets"), `rgForm.ts` | Several towers on one base stand as a fan around it: a yard with houses round it. |
| Paths that run together | `old/regions/rgTrails.ts` | The most important part for the organic look. Paths side by side share one trunk and part like a Y, always clear of houses. |
| Paths painted into the ground | `old/map3d/m3Ways.ts` | No strips lying on the grass. **Leave out** "walked = paved": see rule 1. |
| The middle of a region | `old/regions/rgHubs.ts` | Every region has a place where no tower stands. It becomes the market. |
| Land of each tower | `old/regions/rgFields.ts` | Organic plots that share their borders. A plot is the ground of a house: meadow, building land or yard. |
| Hills from needs | `old/regions/rgFields.ts` (height), `old/map3d/m3Relief.ts` (`reliefFromFields`), `m3Terrain.ts` | What needs much lies higher. Flat ground under every house. The same for every learner. |
| Water, coast, trees, grass | `old/map3d/m3Terrain.ts`, `gl/m3Ground.ts`, `gl/models/tree.ts`, `m3Grass.ts` | Trees stand where nothing is built and never on a path. |
| Light by the hour | `old/wmDaylight.ts` | Morning, noon, evening, night; the choice light or dark stays. |
| People who walk | `old/map3d/m3Walkers.ts` | Their place is a function of a clock that stands still when one is far away: no jump, no frames at rest. |
| Figures | `gl/models/figure.ts`, `m3Guardians.ts` | The guardian is the resident. |
| Saving power | `old/map3d/m3Lod.ts` | Two kinds of devices, budgets for triangles and calls, no shadow maps on a phone. |

**Do not take over:** `MapView.tsx`, the way the whole island is loaded and computed at once (tested up to about 600 towers), closure tables over all towers, the round dark pillars, the many lines of equal width.

### One thing cannot simply be copied
The old placement computes all places again each time, and houses move a little when a tower is added. Orbis stores places and never moves anything (`orbis/place/`, D43, D44). So: use the old steps **once, when a region gets its towers**, store the result, and add later towers only into free plots. Same input, same places on every device; no sine or cosine in what is stored, as in `place/shapes.ts` today.

Keep from Orbis: the one camera, opening by size on the screen (`ui/map3/levels.ts`, `camera3.ts`), names (`names3.ts`), loading only what is in sight, the flat map as a choice, the search.

## 4. New: how a town comes together

**Dense.** Today regions keep gaps (`TOWER_GAP` 120, `SHORE` 60, `LAND_GAP` 40, about half of the land used). In a town, houses of one lane stand wall to wall or nearly so, and neighbouring regions share their border like pieces of a puzzle, with a street on it. Different densities are fine: close round the market, looser at the edge.

**Still room to grow.** Keep about one plot in five free, spread over the region. Until they are needed they are gardens, orchards, small squares. New towers go there first. When a region is full, it gets a suburb at the nearest free edge of the region around it; nobody is pushed aside. Additions of an upper layer use the same gardens, only in that upper world; the base stays as it is (D44).

**Villages first, one town at the end.** At the start most plots are meadow, and a region looks like a village among fields. The more is built, the more the villages grow towards each other. Two finished quarters have nothing between them but a street. Test exactly this with three neighbouring regions.

**Lanes.**
- A house stands beside what it needs; if they touch, no path is needed.
- Every house reaches the market of its region by lanes.
- Between regions there is a road only if towers really need each other across the border. Its width says how many such needs there are: a track for one or two, a trade road for many. Regions without a direct need are reached through others.
- Lanes bend round houses and along the slope. No straight lines across the town, no grid.
- Exact needs are shown only for a chosen house: what it stands on and what builds on it, as light arcs or lit houses.

**Market.** The middle of a region, also of a region of regions, there larger. Each resident has a stall, so one sees how much of the quarter is known. Tapping it opens what Orbis offers for the whole region today (arena, review); build no new game. The market of the whole world has the town hall: "What is due today?".

**Ground.** Water separates lands, brooks and green strips separate regions of a middle level, streets the smallest ones. Mountains as in the earlier world: a region that needs much lies high, the foundations lie low at the water, and high ridges stand between lands. Only inside a quarter the slope is gentle, with flat ground under each house, so that the heights of the houses stay readable. A town on a slope, with lanes that climb, is welcome.

## 5. New: the house

| State | What one sees | Tapping it |
|---|---|---|
| Something is missing | **Meadow** | "Still missing: ...", and these houses light up. Starting anyway stays possible wherever Orbis allows it today. |
| Everything needed is won | **Building land**: stakes, string, a heap of bricks. Visible from far. | the way in |
| Begun | **Scaffold**, as far up as groups are known | go on |
| Won | **House**, light, the guardian lives there | its groups, review |
| Review due | quiet: matt windows, no people | review |
| Fallen | empty: shutters closed, no light, the guardian has left | win it back |

- **Height** = the height Orbis already has (`tallOf` or a gentler curve), as storeys. Always higher for more, never absurd.
- **Each group is one window.** Bright: sure. Matt: fading. Dark: forgotten or not yet known. Use the limits of Orbis (`core/knowing.ts`), invent none. With many groups the windows become smaller, never fewer. Show them on two sides, so that they can be read from everywhere. Say it in words too when tapped, for those who do not see colours.
- **12 to 15 kinds from a kit:** shop, workshop, inn, warehouse, guild house, bakery, scriptorium, round tower, mill, observatory, trading house, garden house, and so on. Each kind is body, roof and one thing of its own. The kind comes from what Orbis knows about the tower (an entrance without needs, mainly calculating, mainly words, pictures or maps, many towers build on it, needs from several regions). Make a small table and show it to me. Where nothing fits, the id of the tower decides. No new field for authors.
- **No two alike:** roof colour, shutters, sign, turn of the house and small things from the id. Everybody sees the same house.
- A house looks at its lane.

## 6. New: life

- Life is the sum of what is known: each known group adds a little. People in the lanes, smoke, stalls, carts, lit windows in the evening.
- **Every won house has one resident.** They walk between their house, the houses it needs, and the market; sometimes along a road into another quarter. So the connections are seen without lines.
- Carts run on a road only when houses on both sides are lived in.
- Show only as many as the device carries (a cap for each kind of device), near ones first. Far away nothing moves. Reduced motion: everybody stands.
- When a review succeeds, the window lights up at once. When a tower is won, the scaffold comes down and the guardian moves in: short, can be skipped.

## 7. What is seen from which distance

Measured by the size of a region on the screen, with soft changes as in `levels.ts`:

1. **Small:** a settlement with its name and how much is known. The number of roofs follows the number of its towers, the light how many are lived in.
2. **Large enough:** it opens and shows its inner regions as settlements, with the roads between them.
3. **Nothing left to open:** the real houses, first simple bodies with roofs, then windows, then people and small things.
4. **Very close:** one house with all details and its way in.

A region with a single inner region is passed without an extra step. What one remembers stays in place at every distance: a settlement stands where its market is, its highest roof where its highest house is.

## 8. Order of work

**Step 1, and then stop: one region as a town.** Behind a switch in "In Erprobung". In the view only: places and lanes are computed for the open region and its neighbours and **nothing is stored**. So I can look at a real region of my own world, for example "Ciśnienie", without any change to my data. It needs: sections 4 and 5, residents, evening light, the three neighbouring regions growing together. Show it with 0, 30, 70 and 100 percent known.

**Step 2, after my yes: the whole world.** Distances (section 7), markets of higher levels, rivers, budgets for 16,003 towers.

**Step 3, after another yes: storing the new places.** My world already has places for all its towers. Laying it anew moves every tower once. It must be a button that I press myself, with a preview, a count and a way back; layers above are handled; progress hangs on the towers and not on places, prove that it stays. Do this before learners use the world: afterwards nothing moves any more.

## 9. Done when (step 1)

- Beside a picture of the earlier world, the land looks like the same world: mountains, water, woods, light.
- From above it looks like a town that grew, not like a grid, rings or a diagram.
- Three finished neighbouring regions have no gap between them; at 30 percent they are still villages.
- Without reading, one finds: where can I build, what is going dark, where is the market.
- Adding ten towers to a finished region moves no house.
- A region with 3 towers and one with 50 both look right.
- The same region looks the same on two devices.
- Phone-sized window with a slowed processor: say the real numbers. Say clearly that it was not a real phone.
- The flat map still works and shows the same states.
