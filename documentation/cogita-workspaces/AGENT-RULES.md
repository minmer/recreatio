# Rules for the agents building the workspaces (2026-12-13)

- Read SPEC.md, DESIGN.md (including "P0 as built" — the API to build against) and DECISIONS.md in this folder; build exactly
  your package. Several packages are built AT THE SAME TIME by different agents in the same checkout: touch only the files
  your package owns. A file owned by another package: only if DESIGN.md gives a rule for it, and then small targeted edits after
  re-reading the file. If you need something from another package that is not there yet, build against the P0 types/stubs and
  write the need into DECISIONS.md under a new number (append; re-read before writing — others append too).
- Read CLAUDE.md, documentation/ARCHITECTURE.md, documentation/LOCALIZATION.md. All UI text via t() with keys in
  frontend/src/locales/{en,de,pl} — all three languages, the locale file your package owns.
- Work on main, leave changes uncommitted (never commit/push/stash). Never write to the production DB (the local backend
  writes to production — use LocalDB only, see memory localdb-testing.md, if you need a DB at all). Do not touch docs/. Do not
  edit applied migrations. No deploys.
- Bash heredocs eat backslashes — write helper scripts with the Write tool into the scratchpad
  C:\Users\AKM.LAPTOP-AKM\AppData\Local\Temp\claude\9b762e4eb9a64e4d\9555af54-a0b4-4f16-9957-0da11483dd3c\scratchpad.
  Keep CRLF files CRLF. The user may commit in parallel; re-read files before editing.
- Kill only processes you started.
- Known failures that are NOT yours: app-cogita-check 2 contest "a round:" checks; good-world I1; app-json-check aborts at
  line 776; tex; wm-guide; wm-presentation (globalAlpha); style font-size 13 > 12. Do not "fix" these.
- Finish with `npx tsc -p . --noEmit` in frontend/ (errors in files of other packages that are mid-work: report, don't fix),
  `npm run app:i18n`, your own new check script, and the existing checks your change could affect. Backend: `dotnet build`
  and `dotnet run --project Api.Tests` in backend/ if you touched C#.
- Do not regenerate ImportCheck.js / ImportFormats.json / ksiazka-AI.md (P7 does it once at the end) unless your own test needs it.
- Report: files changed, what of the spec your package meets and how, test results, what is not done, notes for P7.
- Python is not installed; helper scripts are node scripts written with the Write tool.
- Owner rule (memory "spec examples are demos"): examples in a spec are for VALIDATING the design — small neutral test fixtures,
  not full importable courses; imports are JSON first, media files optional.
- After changing anything that feeds ImportFormats/ImportCheck, the integration regenerates in this order:
  `node scripts/ksiazka-guide.mjs`, `node scripts/import-formats.mjs`, `node scripts/import-check-bundle.mjs`.
