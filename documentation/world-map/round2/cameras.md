# Fixed cameras (defined from the map's own structure, never by coordinates)

All cameras: yaw 0. Viewport = the stage (390x844 DSF 2 phone, 1366x768 DSF 1 desktop). `fitCam(box, vp, yaw, tilt, up=30)` is the app's own
fit (m3Camera.ts). Box of a region = bounding box of its towers' drawn discs (x +- r) plus 90 world units; so it follows the towers when
placement changes. Set through `window.__m3.setCam`, then a zero wheel step (runs the level check), wait until `__m3.busy()` is false, 800 ms,
wait until the frame counter stops (idle), then the shot.

| camera | what | tilt | host focus (content level) |
|---|---|---|---|
| island | fit `input.box` (the whole island) | 52 deg (default) | none (level 0) |
| region | fit the first top region (`map.regions[0]`, placement order) | 52 deg | that region |
| subregion | fit the first leaf region of that region (first child, recursively) | 52 deg | that leaf |
| tower | centre on the first tower of that leaf that has prerequisites; distance = 4 x spacing (spacing = median nearest-neighbour distance of the leaf's towers; 121 at HEAD, so 485) | 45 deg | that leaf + `tower=auto` chosen |
| low | region framing | 30 deg | that leaf |
| high | region framing | 65 deg | that leaf |

The host focus matters: the map's content depends on it (at island level non-attackable towers are flat stubs; the app's own navigation
focuses region -> leaf -> chosen tower). The page therefore loads once per focus (`&at=@top`, `&at=@leaf`, `&at=@leaf&tower=auto`).
Meta of each fixture (region/leaf/tower ids, spacing) is stored in `report-<viewport>.json` next to the images.
Palette dark (`light=dark`), motion reduced, full graphics, real GPU. Fixtures: `chemia86` = chemiaShaped({hints:true}) (86 towers, 3 top regions,
11 subregions); `gen600` = generatedWorld({places:600, stories:6, seed:5}) with 2 top regions and 6+1 areas as in r7/f1. Knowness: first 45 % of cards known.

## Changes after round 2

The definitions are unchanged. The map now re-bases a set camera onto the relief (it adds the ground height `h` and nudges y and distance slightly; asked vs got are both in report-*.json). Tower spacing is now ~151 (chemia86) / ~159 (gen600), so the "tower" camera asks for ~605-636 units; the camera ends at ~553-563 after the relief re-base (it was 485 before). Each shot waits until the frame counter stops, which includes the sharp rest frame (~180 ms after the camera stops).
