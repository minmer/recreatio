# Names of containers on import, and the 3D view of Orbis: plan and state

Branch `work/orbis-names-3d`, own worktree. Nothing of it is in `main`. What was decided on the way stands in `DECISIONS.md` in the root of the worktree
(not in git).

## Parts

| Part | Files | State |
|---|---|---|
| 1 An import never renames a container | importers, previews, guides, `orbis/import/`, renaming in the settings | done |
| 2a Camera, levels, loading (pure) | `orbis/ui/map3/camera3.ts`, `levels.ts`, `names3.ts`, `map/ground.ts` | done |
| 2b The picture | `orbis/ui/map3/scene3.ts`, `land3.ts`, `Map3.tsx` | done |
| 2c Choosing 3D or flat, switch "In Erprobung" | `MapScreen.tsx`, `core/trials.ts` | done |
| 2d Names stay in their land on the flat map | `map/frame.ts` | done |
| 2e Search for a tower | `map/MapSearch.tsx` | done |
| 2f Measuring with an invented world of 16,003 towers | `scripts/orbis-map3-look.mjs` | done |
| 3 Review by somebody who built nothing, pictures, report | | done; waits for the owner |

## How the 3D view works

- **One camera for both maps**: the point looked at and the pixels per unit there, plus a turn and a tilt. The tilt follows the zoom.
- **Places are not computed**: they are the stored ones of the flat map (`WorldTower.x/y`, `WorldRegion.land`).
- **What is drawn is a function of the camera alone.** Regions open, land rises, towers grow out of it by how large they are on the screen at their place.
  So there is no switching between pictures and nothing to animate; a level changes exactly as softly as one zooms.
- **Only what is in sight**: the land of a region is made when its parent opens and let go when it was not seen for long. Towers are taken from the
  regions in sight, never from the world.

## Agreed with the owner for the earlier worlds, and kept here

Zoom leads into the levels without snapping or sudden sizes; towers grow and shrink softly; a tap never zooms out; pillars, height by what stands beneath;
reduced motion; the flat map stays as a choice (`world-map/MAP-USE-ORDER.md`, `cogita-world-concept.md`). About 3D in Orbis nothing was agreed before this.

## Looking at it and measuring

```
node scripts/app-orbis-map3-check.mjs                     camera, levels, names (pure)
node scripts/orbis-map3-look.mjs <folder> [only,words]    pictures at five distances, light and dark, desk and phone
node scripts/orbis-map3-look.mjs walk                     search, flat and back, keys, a tap, 3D taken away
node scripts/orbis-map3-look.mjs measure [desk|phone]     first picture, pictures per second, memory; phone: the processor slowed four times
```

The world of these scripts is invented: 8 continents, 3,420 regions, 16,003 towers, six won. A slowed processor is not a real phone: its graphics chip is
still the one of the computer.
