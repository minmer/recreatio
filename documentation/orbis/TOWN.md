# Orbis as a town: how it is built

The order is [ORBIS-TOWN.md](ORBIS-TOWN.md). Built: steps 1 and 2, the whole world as land with towns, behind the switch "Orbis as a town" in "Being tried out".
With the switch on, the map offers "Towns" beside 3D and Flat; a region still has "As a town", which goes straight there.
Everything is computed for the view; nothing is stored and no data is changed. The code lies in `frontend/src/app/orbis/ui/town/`.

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
| `m3Ways` | ways painted into the ground; the same for every learner, never wider or brighter | success belongs to the house |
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
- Places come from the map, drawn together by one factor. Cities that would touch are pushed apart.
- Roads run only between cities whose towers need each other; a far need goes through the cities between.

## What one sees from where

| Distance | Picture | Names |
|---|---|---|
| the world | land, sea, rivers, woods as colour; fewer and larger roofs | lands, each with how much is won |
| a land | towns as groups of roofs, roads, single trees | cities, with how much is won and a sign when something is to be repeated |
| a city | every house with its plain shape, lanes, markets | quarters |
| a quarter | real houses with windows, scaffolds, stalls, residents | quarters, then houses |

From far away, towers that are not built yet are shown as pale straw roofs, so that a town looks as large as it is. They go as one comes near, and the meadow or the building land stays. The bar at the name says what is really won.

The town hall stands in the seat of the whole world. It says "What is due today?" and opens the repetition.

## How it is made

| File | Task |
|---|---|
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
| `TownView.tsx` | hands, names, signs, the light that leads to the needs of a chosen house |

Measured with an invented world of 16,003 towers in 152 cities:

| | First picture | Complete | Pictures per second | Memory |
|---|---|---|---|---|
| computer | 2.1 s | 2.7 s | 60 | 257 MB |
| window of a phone's size, processor slowed four times | 3.8 s | 5.5 s | 48 to 60 | 141 MB |

No real phone has been measured.

Rules of movement: gliding is W1, the scaffold that comes down is W6. Residents who walk have no rule of their own in COGITA.md yet; the order for the town asks for them.

## Which tower becomes which house

Only from what the world knows already. The first line that fits counts. Kinds of questions (calculating, words, pictures) are not known before a tower is opened, so they are not used.

| If the tower … | it is |
|---|---|
| needs nothing | an inn: here one arrives |
| carries five towers or more | a guild house with a stepped gable and a small bell tower |
| needs something from another region | a trading house with an arcade |
| has seven question groups or more | a scriptorium: slate roof, stair tower, many windows |
| needs four towers or more | a warehouse with a loading beam |
| is high up (4 or more) and carries nothing | one in four: an observatory or a round tower |
| takes eight minutes or more | a workshop |
| stands at the edge and carries nothing | a mill, a garden house or a dwelling (by its id) |
| anything else | a shop, a bakery, a workshop or a dwelling (by its id) |

Roof, colours, shutters, sign and small things come from the id. Storeys: 1 to 4, slowly more with the height of the tower.

## What a state looks like

| State | Picture | Sign from far |
|---|---|---|
| something is missing | meadow with flowers | none |
| one can begin | stakes, string, bricks, a pole with a flag | yellow diamond |
| begun | walls as far up as groups are known, scaffold | none |
| won | house, light, a resident, a stall on the market | none |
| to be repeated | house without people, dull windows | clock |
| fallen | shutters closed | crossed square |

Every question group is one window, seen from the front and from behind: bright from 30 %, dull from 10 %, dark below (the limits `WARN` and `GONE`).

## What holds and what does not yet

- The same input gives the same town on every device. New towers go into gardens (`addTowers`) and nobody moves. As nothing is stored, the view lays the town anew each time: this becomes a promise only when places are stored (step 3). A suburb for a quarter whose gardens are full comes with it.
- In a very large world seen whole, a town is only a few points; the names and bars carry that view.
- Sets of towers are not drawn as yards yet.

Checks: `node scripts/app-orbis-town-check.mjs`; to look, walk and measure: `node scripts/orbis-town-look.mjs`.
