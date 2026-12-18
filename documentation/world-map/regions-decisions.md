# Regions view ("regiony (test)") — decisions

Append only; each agent adds its own section.

## Part C — declarations, layer model, view checks (2026-12-18, agent "layers")

Files: `frontend/src/app/cogita/worldmap/regions/rgHints.ts` (new keys), `rgLayers.ts` (model), `rgChecks.ts` (checks), `rgImport.ts`
(import wiring), `json.ts` (two hooks), `locales/*/cogitaMapView.json`, guide `templates/cogita/weltkarte-AI.md` §5d + §11,
`cogitaDataFormat.json` s19MapHints, fixture `frontend/scripts/fixtures/regions-example.json`, test `scripts/app-wm-regions-layers-check.mjs`.

1. **Everything in `settings.mapHints`, nothing on the episode / worksheet documents.** New keys `stories` and `labs`, each entry
   names its document with `of` (like `short`/`at`). Rejected: optional keys on `episode`/`worksheet` docs — `episodeJson`/
   `workspaceJson` rewrite only known keys (a re-save in the editors would drop them), the layer checks and the Jint bundle would
   need the same keys, and the view-only meaning would leak into the learning documents.
2. **Reused what exists**: stations = episode segment links in order (then `towers`, markers), parts = segments, checkpoints = episode
   `checkpoints`; lab "needs" default = towers of phases with `"purpose": "review"`, "uses" default = its other task/method towers,
   method default = `methods[].name`; question path = `qpath` (name/promise/steps/anchors/check) and lesson = `classsession` items —
   **no new keys for paths and lessons** (rejected: `paths`/`lessons` lists in mapHints for colour/name — nothing the view needs).
3. **`at` stays the one "place" key** for labs, episodes, question paths and lessons (rejected: an `at` inside each `stories`/`labs`
   entry — two ways to say the same thing). A story additionally has `start` ("edge" | tower) = where the route begins; its sign
   stands at `at`, else at the start tower.
4. **Role default = taught** for every tower the episode links; **"required" derived when the key is absent** (direct prerequisites of
   taught/refreshed towers outside the episode); `"required": []` = none. Rejected: no derivation (Chemia would have to list them all).
   A tower in two role lists: first of required › refreshed › taught › story wins (+ warning). Towers given a role but not linked
   join the stations after the linked ones; required towers are not stations unless linked.
5. **Open rule** `"open"`: "all" (default) | "any" | "always" | n ≥ 1; unreadable → "all" + warning. Without learner state nothing
   counts as conquered (author view: every lab with needs is closed, every required tower missing).
6. **Colour**: only `"#rgb"`/`"#rrggbb"` (also key `color`); rejected: palette names (no shared palette of the view yet). The guide
   notes it is the one colour allowed in an import (§7 otherwise forbids colours).
7. **Story progress**: the model takes an optional `storyAt(episodeId) → {part?, done?}`; phase 2 fills it from
   `positionFor(learner.progress.positions, { id: EPISODE_POSITION(id), ref })` with `storyPositionOf` (step `<segment>@<sec>`).
   The map data (`useRegionsData`) does not carry learner positions today — left to phase 2, not faked.
8. **Region cohesion (regionLoose)**: at every level; a sub-region counts only prerequisites whose tower is inside its parent (the
   parent's outward pull is the parent's finding); judged only from 3 counted prerequisites; < 80 % → warning naming the towers with
   outward prerequisites (most first, 6 named + "and N more"). Prerequisites to towers in no region count as outward. Rejected:
   top level only (misses loose sub-regions — Chemia's 14 areas), or counting every edge at every level (floods sub-regions).
9. **Import wiring**: unknown "@name" references in mapHints are reported in `planImport` with their exact path (the generic
   `docFieldMissing` is silenced for `mapHints.*` paths so it is said once); wrong kinds and the structural checks run after the
   plan (`rgImport.ts`, next to `landscapeImportWarnings`) on the base as it will be. In the import a "tower" is any non-question
   entry and areas come from `"part"` fields (no map is built there). Runs only when the base has `mapHints`; everything is reported
   when this import brings `mapHints`, otherwise only warnings about what the import touches. All are warnings, never blocking.
10. **Texts** in a new locale file `cogitaMapView.json` (`check.*`, `want.*`, `role.*`, `lab.*`, `panel.*`) — rejected:
    `cogitaRegions.json`, which the rendering agent is editing. `panel.title` = „Sprawdzenie widoku" / "View check" / "Ansicht prüfen".
11. **Guide layout**: §5d keeps the short syntax and points to a new §11 at the end with the details and the complete example;
    rejected: all inside §5d — it pushed §8 ("levels": 2) out of the first MCP part (`app-good-world-check` "no contradiction").
12. **`check.mjs`**: the new test is found automatically (`scripts/app-*-check.mjs`); it measures no time, so it is not added to the
    `ALONE` list (rejected: listing it there like `app-wm-regions-view-check`, which is there only because it measures time).
