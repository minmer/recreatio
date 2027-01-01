# Orbis as a town: how it is built

The order is [ORBIS-TOWN.md](ORBIS-TOWN.md). Step 1: one region and its neighbours, behind the switch "Orbis as a town" in "Being tried out".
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

## How it is made

| File | Task |
|---|---|
| `quarters.ts` | which regions become one town: the one asked for and up to four neighbours |
| `plan.ts` | quarters, markets, lanes, plots, which tower stands where |
| `houses.ts` | kind, look and state of a house; `pretend` shows 0, 30, 70, 100 percent for trying out |
| `land.ts` | ridges, coast, brook, woods; what is painted on the ground (ways, paving, yards, shadows) |
| `life.ts` | the net of lanes and who is where at a given moment |
| `camera.ts` | the eye |
| `gl/` | the picture: houses from a kit, shaders, three.js |
| `TownView.tsx` | hands, names, signs, the light that leads to the needs of a chosen house |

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
- Sets of towers are not drawn as yards yet.

Checks: `node scripts/app-orbis-town-check.mjs`; to look, walk and measure: `node scripts/orbis-town-look.mjs`.
