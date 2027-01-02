# Orbis as a town: how it is built

The order is [ORBIS-TOWN.md](ORBIS-TOWN.md). Built: steps 1 to 3, the whole world as a map that becomes towns when one comes near, with places that are kept, behind the switch "Orbis as a town" in "Being tried out".
With the switch on, the map offers "Towns" beside 3D and Flat; a region still has "As a town", which goes straight there.
The view is computed; only the places of the houses are stored, and only when somebody who may write has said so. What somebody has learned is never touched. The code lies in `frontend/src/app/orbis/ui/town/`.

## What comes from the earlier world

The earlier world stays as it is. Nothing is imported from `cogita/worldmap`, except its colours of the hours (`wmDaylight`, `wmColors`), which the two Orbis maps use already.

### Taken

| From | What | Why |
|---|---|---|
| `m3Grass` | the drawn blades of grass, their green and their warmth | the ground is what one knows the earlier world by |
| `m3Shaders` | light, mottled ground, hillshade, rock on steep ground, sand, sea with a bright shelf and foam, haze | same land in the same light; two worlds that look unrelated would be two worlds |
| `m3Kit` | the low warm sun from the south-west, cool sky, soft shadows away from the sun | the mood of the late afternoon |
| `tree` | fir, round tree, poplar; groves keep to one kind | cheap, and known |
| `figure` | the small person of round forms, 7 high | a resident is the guardian of his tower, so he looks like him |
| `wmDaylight` | the colours of the hours | evening is the same evening |
| `m3Walkers` (idea) | where somebody walks is a function of the clock, nothing is kept | same on every device, nothing to store, stands still when motion is off |

### Adapted

| From | What changes | Why |
|---|---|---|
| `rgPlace` | free spots in the order of needs, settling by exchange, free plots; the spots lie along lanes and not on a grid | houses of a town stand on their lane |
| `rgTrails` | trunks that part like a Y; they grow from the market to land no lane reaches yet | no lane may run through a house or straight to a goal |
| `m3Ways` | ways painted into the ground; the same for every learner, never wider or brighter | success belongs to the house and, on the flat map, to the colour of the land |
| `rgHubs` | a middle without a tower; it is a market with a stall for every resident | the market replaces the round pillar |
| `rgFields` | areas that share borders; a street runs on each border; the ground rises gently with the heights of the towers | quarters grow together instead of lying side by side as discs |
| `m3Relief`, `m3Terrain` | ridges, cliffs, beach; the land is formed round the town: high side behind, low side to the sea, flat under each house | the old land is one island with a fixed plan |
| `m3Lod` | two sets of limits (computer, phone), no shadow maps; shadows are painted once into the ground | a town has many more corners than a field of pillars |

### Left

| What | Why |
|---|---|
| `MapView.tsx` and `m3Gl` | grown around the old island, its panels and its stories |
| whole island loaded at once, closure tables over all towers | Orbis worlds have up to 200,000 entries |
| round dark pillars, hubs, plates | they are what the town replaces |
| many equal lines between towers | the exact needs are shown only for one chosen house |
| wider or paved ways through learning | the order forbids it |
| ownership colours and the orange border on the ground | the houses say it |

## What is a city

Every world says for itself at which depth of its regions a region is drawn as one city: `cityLevel`, 1 to 9 ([FORMAT.md](FORMAT.md); also on the author's page of the world).

- What lies inside such a region are its quarters. What lies above it is land with a name.
- A region that ends earlier is a city where it ends. Towers that lie directly above the level are a city of their own.
- A world that says nothing gets the first depth at which no city has more than 300 houses. If the chosen depth would make a city of more than 600, the next deeper one that fits is taken; the deepest depth is always allowed.
- Every land has one city near its middle as its seat, and so has the whole world. The main market of a seat is larger.
- Places come from the map. Each city is then drawn to its neighbours until they touch: fully built, the world is one large city and the cities are its parts. Between two cities runs one shared border; no house crosses it, and a short way leads over it even where no tower needs another.
- The coast is made for the whole: bays, capes and islands grow with the size of the world, and all cities lie on one land.
- A world whose places are already kept stays as it is until somebody lays it out anew.
- Roads run only between cities whose towers need each other; a far need goes through the cities between.

## What one sees from where

From afar it is a flat map, seen straight down. The town with its houses and residents exists only near by. Distances are measured in pixels for a unit of ground, so that a phone and a computer change at the same moment.

| Distance | Picture | Names |
|---|---|---|
| the world | flat map: lands in their colours, sea, rivers, borders; the built ground of every city, which grows with what is won | lands, each with how much is won |
| a land | the same map; roads as lines; from about 0.4 pixels for a unit (a house is then about 10 pixels wide) the built ground gives way to the plan of houses and lanes | cities, with how much is won and a sign when something is to be repeated |
| a city fills the picture | between 0.85 and 1.25 pixels for a unit (a house is then 20 to 30 pixels wide) heights, trees and light come, and the eye sinks from straight above to along the lanes | quarters |
| a quarter | real houses with shutters, scaffolds, stalls, residents | quarters, then houses |

On the flat map:

- Houses too small to be told apart are not drawn. Instead the built ground of a city grows from its middle with what is won there, until at 100 percent the cities meet. Where nothing is won there is a small dot.
- All cities of one land share its colour. The more is won in a city, the fuller the colour of its ground. Without anything won it is nearly paper, and only the border keeps its colour.
- A house is its ground plan: brick red when won, light orange when it waits to be repeated, grey when forgotten, sand when begun, yellow when one can begin, pale when something is missing.
- There is no evening and no shadow, only the light or dark look of the app.
- Nothing moves. Rising follows the hand that zooms, or the glide of W1; it is no movement of its own.

The town hall stands in the seat of the whole world. It says "What is due today?" and opens the repetition.

## How it is made

| File | Task |
|---|---|
| `Town.tsx` | the view with its places: loads what is kept, the button "Places" for those who may write |
| `kept.ts`, `settle.ts`, `../../store/town.ts` | places that are kept: growing, packing, a place for new houses after an import, loading and saving |
| `cities.ts` | which regions are a city, where they lie, the roads between them |
| `country.ts` | the land as a function of the place: coast, ridges, rivers, woods; its pieces by distance |
| `cover.ts` | what is painted on the ground: ways, paving, yards, shadows |
| `plan.ts` | quarters, markets, lanes, plots, which tower stands where |
| `planner.ts`, `plan.worker.ts`, `spawn.ts` | planning cities beside the page, the nearest first; on the page itself where workers are not allowed |
| `facts.ts`, `names.ts` | what the town needs to know of a tower; which names are shown |
| `houses.ts` | kind, look and state of a house; `pretend` shows 0, 30, 70, 100 percent for trying out |
| `life.ts` | the net of lanes and who is where at a given moment |
| `camera.ts` | the eye |
| `gl/world3.ts` | the picture; puts together `ground3` (pieces of land), `many3` (roofs, trees), `people3` (residents, carts), `build` (the kit of houses), `shaders` |
| `TownView.tsx` | hands, names, signs, the light that leads to the needs of a chosen house; on the flat map the roads and the dots of cities where nothing is built |

Measured with an invented world of 16,003 towers in 152 cities:

| | First picture | Complete | Pictures per second | Memory |
|---|---|---|---|---|
| computer | 2.2 s | 3.4 s | 53 to 60 | 179 MB |
| window of a phone's size, processor slowed four times | 3.6 s | 7.0 s | 51 to 60; 20 to 28 while a city is rising | 104 MB |

No real phone has been measured.

Rules of movement: gliding is W1, the scaffold that comes down is W6, the residents are W13. A resident goes only to the houses his tower needs, and only to those that stand already; who has none stays at home.

## Places that are kept

- Until somebody who may write presses "Places" and keeps them, the view works them out anew each time.
- "Lay out anew" works everything out again and shows it before anything is saved, with how many houses would stand elsewhere. "Another arrangement" gives a different one. "Back to the places before" undoes the last time.
- With kept places nobody moves when the world grows. A new tower gets a garden of its quarter, then a suburb at the edge of the town; a new region becomes a quarter, a new city looks for room beside its neighbours. This happens with the import itself.
- The kind of a house is kept with its place. The level of a city too: if it is changed on the author's page, that holds once the places are laid out anew.
- They are one sealed file of the world (about 104 characters for a house), named in the entry of the world. The places on the other maps are not touched.

## Which tower becomes which house

A house shall not tell what kind of questions it holds. Its kind is drawn by lot from the id of the tower; the content only makes some kinds a little likelier. Whoever has spent a long time in a world may notice it. A single house says nothing.

| If the tower … | then a little likelier |
|---|---|
| needs nothing | an inn |
| carries five towers or more | a guild house |
| needs something from another region | a trading house |
| has seven question groups or more | a scriptorium |
| needs four towers or more | a warehouse |
| is high up and carries nothing | an observatory, a round tower |
| takes eight minutes or more | a workshop |
| stands at the edge and carries nothing | a mill, a garden house |

Roof, colours, shutters, sign and small things come from the id. Storeys: 1 to 4, slowly more with the height of the tower.

## What a state looks like

| State | Picture | Sign from far |
|---|---|---|
| something is missing | meadow with flowers | none |
| one can begin | stakes, string, bricks, a pole with a flag | yellow diamond |
| begun | walls as far up as groups are known, scaffold | none |
| won | house with open shutters and flowers, a resident, a stall on the market | none |
| to be repeated | house without people, shutters half closed | clock |
| fallen | boards before all windows | crossed square |

Every question group is one window, seen from the front and from behind: shutters wide open from 30 %, half closed from 10 %, closed below (the limits `WARN` and `GONE`). By day the sky stands in the glass. Only when it gets dark does light come out of the open windows, and a little out of the half closed ones.

## What holds and what does not yet

- The same input gives the same town on every device. Once the places are kept, nobody moves any more.
- Sets of towers are not drawn as yards yet.

Checks: `node scripts/app-orbis-town-check.mjs`; to look, walk and measure: `node scripts/orbis-town-look.mjs`.
