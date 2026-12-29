# Orbis: status

## Before you deploy

- **The website alone may be deployed now.** It works with the present service and database. New for everybody: the five parts stand together under "Cogita" in the menu, with the names Bibliotheca, Lexicon, Orbis, Scriptorium, Cantorium; "Earlier worlds" stands below the Lexicon. All old addresses still lead to the same places.
- **The service** may be deployed before or after the migration. It then answers `/workspace/library/features` and can remove many files at once. Nothing else changes for people.
- **Migration 0167** (only adds the collection kind `orbis`) is needed before the first Orbis world can be made. **Migration 0168** (review log, only adds) belongs to the service of this state; without it the service works as before and offers no review log. Suggested order: migrations, service, website.
- **The service no longer writes the contents of tool calls of assistants into its log file.** The library behind them did that until now. Log files written so far on the server may still hold such lines: delete them once after deploying.
- **Switch:** Orbis is hidden. The operator turns it on under Account → This device → "Orbis", for this device only. Behind it one can already make a world, learn, conquer and repeat; importing through a page and editing are still missing there. **Do not make real worlds with it yet:** an independent review found faults (old covers after a change in the base, two tabs without an account, an older state after a restored backup); they are being put right before the switch goes.

## Where things stand

| Stage (order section 3, step 5) | State |
|---|---|
| Reading, starting point, design | done; findings in [reading/](reading/), design in [ARCHITECTURE.md](ARCHITECTURE.md), reasons in [DECISIONS.md](DECISIONS.md) |
| 1 New arrangement: menu, names, addresses | done |
| 2 Core of Orbis | done |
| 3 Storage, layers, import and export | done; the common import page follows with the author side |
| 4 Sample region from import to repetition | done in the real app against LocalDB: `templates/orbis/sample/` imported (two layers), learned, conquered, repeated, exported |
| 5 Map, tower, arena, tree, repetition | built, last corrections; the author side is built, not yet joined |
| 6 Lexicon and connections | built, being joined |
| 7 Review log and AI access | service done (0168); the website part is being joined (contract: [REVIEW-LOG.md](REVIEW-LOG.md)) |
| 8 Transfer | being built |
| 9 Cleaning up, guides, final check | — |

## How to go on after an interruption

1. Read this file, ARCHITECTURE.md and DECISIONS.md, then `git worktree list`: work in progress lies in the worktree `../recreatio-orbis` beside the owner's folder (detached, never pushed). What is finished is committed on `main`.
2. Check `~/.claude/usage.json` (stop at 80 percent of the week).
3. The service may only be started against LocalDB: instance `rcorbis`, database `rc_orbis`. A hook refuses everything else.
4. Continue with the first stage above that is not done.

## Starting point (2026-12-29, commit 3e0b9c9e5)

- `dotnet build recreatio.sln`: 0 warnings, 0 errors. Kernel.Tests: 126 passed. Api.Tests without a database: passed.
- `vite build`: passes. Type check: passes.
- Front-end checks: 317. **Failing before any change** (repeated in the unchanged folder): `app-cogita-check` (TypeError, reading `kinds`), `app-lemma-check` (`templates/cogita/pytania.json` is not the generated one), `app-name-find-check` (TypeError, `lib.docs` is not a function).
- `app-json-check` and `app-workspace-print-check` fail in a fresh checkout because of line endings (`core.autocrlf`); the first passes in the owner's folder.
- Not settled yet, 13 browser and timing checks that failed under load. To be run alone, on the untouched commit and on the new state: `app-bench-frame`, `app-map-start`, `app-tower-address`, `app-wm-3d`, `app-wm-arena`, `app-wm-home`, `app-wm-loading`, `app-wm-motion`, `app-wm-telemetry`, `app-wm-tries`, `app-wm-ways`, `app-wm-spacing`, `app-cantorium`.
- Under load many checks fail for no reason of their own. Run them alone, with a TMP/TEMP folder of their own, before a failure counts.
- Some checks draw the pictures under `documentation/cogita-workspaces/pictures/` anew. Such changes are never committed with a package.
