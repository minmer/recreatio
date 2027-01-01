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
