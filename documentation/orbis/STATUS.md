# Orbis: status

## Before you deploy

- **Nothing has to go first.** So far this folder holds only documents of the rebuild. Website, service and database are unchanged.
- **Switch:** none yet.

## Where things stand

| Stage (order section 3, step 5) | State |
|---|---|
| Reading, starting point, design | done; findings in [reading/](reading/), design in [ARCHITECTURE.md](ARCHITECTURE.md), reasons in [DECISIONS.md](DECISIONS.md) |
| 1 New arrangement: menu, names, addresses | being built |
| 2 Core of Orbis | being built |
| 3 Storage, layers, import and export | service and store being built; import next |
| 4 Sample region from import to repetition | — |
| 5 Map, tower, arena, tree, repetition | — |
| 6 Lexicon and connections | — |
| 7 Review log and AI access | — |
| 8 Transfer | — |
| 9 Cleaning up, guides, final check | — |

## How to go on after an interruption

1. Read this file, ARCHITECTURE.md and DECISIONS.md, then `git worktree list`: work in progress lies in the worktree `../recreatio-orbis` beside the owner's folder (detached, never pushed). What is finished is committed on `main`.
2. Check `~/.claude/usage.json` (stop at 80 percent of the week).
3. The service may only be started against LocalDB: instance `rcorbis`, database `rc_orbis`. A hook refuses everything else.
4. Continue with the first stage above that is not done.

## Starting point (2026-12-29, commit 3e0b9c9e5)

- `dotnet build recreatio.sln`: 0 warnings, 0 errors. Kernel.Tests: 126 passed. Api.Tests without a database: passed.
- `vite build`: passes. Type check: passes.
- Front-end checks: being measured; the first run was under heavy load, failures are repeated alone before they count.
