# Orbis: status

## What the owner has to do

1. On the server, once: delete the old log files of the service. Until now the library behind the assistants' connection wrote the contents of their calls into them. The service of this state no longer does.
2. `deploy.bat app`, whenever the new state shall reach the phones. The installed app goes on working as it is.

Migrations 0167 and 0168 have been run on production by the owner.

## Deployments

| What | Last working state before | New |
|---|---|---|
| Website (`docs/`) | commit `73abeec65` | commit `510577e1d`, live since 2026-12-29 |
| Service (`backend/`) | commit `3e0b9c9e5` | commit `ee8d0c671`, live since 2026-12-29 |

Going back: the website with a new commit that restores `docs/` from the commit in the second column; the service by publishing `backend/` of that commit. The database needs nothing: 0167 and 0168 only add.

**To hide Orbis again:** undo the commit "Orbis: the switch is gone". Worlds that exist stay untouched.

## Without signing in (2026-12-30, not deployed yet)

Built: visits in public worlds, learning for good with a personal link or a place of a class, worlds attached to a class, the line in the service, also for accounts of a class, and the progress of a place that is linked with an account (D91 to D94). No migration.

Before deploying: 1. run `backend/Api/Sql/diagnostics/orbis-open.sql` on the server (it only reads) and look at its three lists; 2. the service; 3. then the website.
Shown in the real app against a local database: `scripts/orbis-open-look.mjs`.

## Filters: choosing what concerns me (2026-12-31, branch `work/orbis-filters`, not deployed)

Built: the format `recreatio/orbis-filter` with export, preview, check and guide; the choice of a learner on all their devices; the screens. Choosing stands behind the switch `orbis-filters` on the account page, which only the operator sees; without it a world with filters behaves as before. Decisions D95 to D106, design [FILTERS-DESIGN.md](FILTERS-DESIGN.md). No migration.

Before deploying: the service first (it lists and checks the new format), then the website. An older website learns in a world with filters as before; it cannot save as an author there until it is reloaded.

Not built yet: a screen for filters a learner makes for themselves (reading and writing them is ready in `import/ownFilter.ts`), and the recommendation of a class (FILTERS-DESIGN, 5j). A filter does not yet point at the document of its curriculum in the Bibliotheca. `get_orbis` of the assistants' connection does not show filters.

## Stories (2027-01-02, not deployed yet)

Built: the format `recreatio/orbis-story`, a world as one ZIP with its sounds and pictures, the player with voice, music and highlighted words, places kept on all devices, the author's view, the conversion of stories of a knowledge base, and both in the assistants' connection (`get_orbis`, `get_orbis_checks`, `check_import`). Decisions D112 to D119. No migration.

Before deploying: the service and the website together. As soon as a world has a story, a website that is still open from before learns on but saves nothing as an author until it is reloaded.

Not built: editing single steps on the screen (a story is changed by import, like a tower), stories in a lesson with a teacher, laboratories inside a story.

## Sounds of slides and questions, and skipping (2027-01-02, not deployed yet)

Built: `audio` on slides and questions in the towers, with import, export, ZIP, warnings and the author's view; "Skip, ask in 3 hours" at every question, and "I can't listen now" at those with a sound. Decisions D120 to D122. No migration.

Before deploying: the service and the website together, like the stories. A website still open from before drops sounds of towers it saves.

## Where things stand

All nine stages of the order are done; the summary for the owner is [REPORT.md](REPORT.md) (German). Design: [ARCHITECTURE.md](ARCHITECTURE.md), reasons: [DECISIONS.md](DECISIONS.md), review log: [REVIEW-LOG.md](REVIEW-LOG.md), what had to keep working: [INVENTORY.md](INVENTORY.md).

Shown in the real app with the real service on a local test database: both sample layers imported, exported, imported again without a change; a tower won by clicking, the arena, the tree, fading and repetition; the database put back to an older backup in the middle (Orbis says so, saves nothing until it is decided, keeps the answers, gives no number twice).

**Not checked:** a real phone; Firefox by hand; a world of 100,000 towers on anything but a fast laptop.

## Checks

- `dotnet build`: 0 warnings, 0 errors. Kernel.Tests 126; Api.Tests 1296 without a database, 2196 with one, 1349 with the deletion database.
- Front-end checks: 341. **Failing before the first change and still:** `app-cogita-check`, `app-lemma-check` (`templates/cogita/pytania.json` is not the generated one), `app-name-find-check`; `app-wm-3d`, `app-wm-spacing` (2), `app-map-start` (a button of 41 instead of 44 px), `app-wm-overlay` (a tap on the sea), `app-cantorium` (two rows of "sung again" in the control room). Only in a fresh checkout, because of line endings: `app-json-check`, `app-workspace-print-check`.
- Checks that measure time (`app-wm-*`, `app-tower-address`, `app-bench-frame`, `app-cantorium`, `app-scheme-drawing`) fail while the computer is busy. Run them alone, with a TMP/TEMP folder of their own, before a failure counts.
- Some checks draw the pictures under `documentation/cogita-workspaces/pictures/` anew. Such changes are never committed with a package.
