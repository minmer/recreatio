# The whole of REcreatio: status

Order: [RECREATIO-ORDER.md](RECREATIO-ORDER.md). It was carried out after the Orbis order ([../orbis/STATUS.md](../orbis/STATUS.md)).

## Package before going online, and getting back into an account (2027-01-01)

- **Main** holds the sources, the personal links and R38 to R40. Not pushed, not online. Migrations still to run: 0171 and 0172, nothing else (dry run on a test database at 0170).
- **Getting back in with chosen helpers** (branch `work/recovery`, migration 0174, not in main): **complete, waits for a second look.** The code changed after two reviewers had read it. Proof against a
  local service with invented people: `frontend/scripts/recovery-service-check.mjs`, 93 checks. Not done: the pages were not played through to the end in the real app
  (`recovery-look.mjs`), the whole check series did not run on this branch, and a closed phone gets no message. The rule stands in CLAUDE.md, why and how in DECISIONS.md R41 on that branch.

## Group rules, "no new conversation", legal texts, files of a group, Orbis without signing in (2026-12-31): online

Main is pushed. The service and the website are online from it since 2026-12-31; the owner publishes the app. Why and how to take it back:
[DECISIONS.md](DECISIONS.md) R24 to R29, [../orbis/DECISIONS.md](../orbis/DECISIONS.md).

- **Migration 0170 is on production and closed.** An earlier form of it ran first, then the final file from main by hand, without errors. A check confirmed that everything
  of the final file is there; its checksum was corrected and the dry run is clean. Never change this file again: every further change of the database gets a new number.
- The pages in list 4 of `Sql/diagnostics/part-files.sql`: save each once with the new app, then run the list again.
- Once a group has a description, do not go back to an older service: it does not know these rules.
- The terms of use hold from 1 January 2027 (`frontend/src/app/agreement/terms.json`). Submit to Google Play only after that day and with this app online.

Next, each on a branch of its own and in this order: point 13, steps 1 and 2; filters in Orbis ([../orbis/ORBIS-FILTERS.md](../orbis/ORBIS-FILTERS.md)); step 1 of the new key.

| Part | State |
|---|---|
| No new conversation with a person, reporting a person | built, checked by somebody who did not build it |
| Legal pages, agreeing before writing, blocking an account | built, checked by somebody who did not build it |
| Files in a part for one group go only to this group | built, checked twice |
| Orbis without signing in; a class opens its Orbis worlds | built, checked twice |
| Rules for groups: protected parts, description, entering, table of rights, a whole group enters another | built, checked six times; groups from before change only by their leaders |
| Moving personal data of older groups | only a preview; waits for the owner's yes |
| Personal link belongs to the person, class place only for learning (point 13, steps 1 and 2) | allowed by the owner, being built on a branch |
| New key when somebody leaves, step 1 | allowed by the owner, comes last, on a branch |
| Insight of parents, and the other steps of both | concepts, nothing built |

Not checked: a real phone, an installed older app, Firefox, a real SQL Server 2012 or 2014, printing.

## The owner's answers of 2026-12-30

Built on main, one commit for each stage; why and how to take it back: [DECISIONS.md](DECISIONS.md) R15 to R23, per point [PLAN.md](PLAN.md).
Not pushed and not deployed by the one who built it.

| Point | State |
|---|---|
| 1 the look, 10 the names | built: "Trail" quieter; [look.html](look.html) shows before, quiet, very quiet |
| 2 older pages, 9a bookings of a person | built; noting a booking by hand waits for 0169 |
| 3 files of pages | built; `Sql/diagnostics/page-files.sql` before the service is deployed |
| 4 links | built: one dialog, first for whom |
| 5 names in a group | built with the rules for groups, see above |
| 6 bin for pages | built, hidden until 0169 has run |
| 7 earlier worlds with the learners' progress | built; somebody signed out cannot open an Orbis world, so with a personal link or without an account it is offered after signing in |
| 8 one tool, 9b forms and bookings | concepts, nothing built: [CONCEPT-MOTION.md](CONCEPT-MOTION.md) with [motion-sample.html](motion-sample.html), [CONCEPT-SIGNUPS.md](CONCEPT-SIGNUPS.md) |
| 11 the signed record | built: every night, one line in Matters (Sprawy) |

Before and while deploying, in this order:

1. Run `backend/Api/Sql/diagnostics/page-files.sql` on the database (it only reads). Its second list names pictures that would no longer be shown.
2. Migration 0169 (only adds). It may also run later; the bin and the notes on bookings stay hidden until then.
3. The website, and the service directly after it. Then the app for phones: older installed apps show the text of sealed pages without their files.
4. The first check of the signed record says once that there was no earlier state. That is as it should be: confirm it.
5. Once pages lie in the bin, do not go back to an older service: it does not know the bin and shows them again.

## What the owner has to do (order of 2026-12-29)

1. Open [entscheidungen.html](entscheidungen.html) in a browser, choose, copy the answer at the end and send it. Nothing hangs on it: what is
   recommended there is either built already or can wait. The complete version was given to the owner as a private page.
2. On the server, once, if not done yet: delete the old log files of the service (why: [../orbis/STATUS.md](../orbis/STATUS.md)).
3. Nothing in the database: this order needed no migration.
4. The Android app was not published. Installed apps go on working with the new service; a new version of the app (`deploy.bat app`) brings the
   new look to the phone.

## Where things stand

| Stage | State |
|---|---|
| 1 Look at everything | done: [INVENTORY.md](INVENTORY.md), [MODULES.md](MODULES.md), [GROUP-ACCESS-TODAY.md](GROUP-ACCESS-TODAY.md), [THINGS.md](THINGS.md); the finished state was used once more as five people (priest, animator, candidate, mother with a link, old man) |
| 2 A face of its own | done: look "Trail" (`ui/look`, `ui/trail`, R4), light and dark, large text, high contrast; [vorher-nachher.html](vorher-nachher.html) |
| 3 Access for a group | done: every group has its entrance `#/moje/<group>` (`groupspace/`, R1, R2, R5, R12); checked by an agent that did not write it |
| 4 How pages are made | done: new pages are documents (`pages/doc/`, R3, R6, R13); old pages are unchanged |
| 5 Lighter | done (R8), table below |
| 6 Tidy the code | done: two files and 66 names nobody used, one `clamp`, old reports in `documentation/archive`, three checks repaired that had stopped half way |
| 7 One order, decision artifact | done: R7, R9, R10, R14; ten decisions wait in [entscheidungen.html](entscheidungen.html), a plan for each in [PLAN.md](PLAN.md) |
| 8 Connect and finish | see "Live" |

## Faster, measured the same way before and after

`node scripts/app-weight-check.mjs <built website>`: a slowed phone (processor 4 times slower, slow network), empty cache, sizes compressed.

| First load | before | now | stands after, before | now |
|---|---|---|---|---|
| Public page | 1604 kB | 457 kB | 9.6 s | 4.0 s |
| Sign-in | 1603 kB | 376 kB | 9.7 s | 3.3 s |
| Workspace start | 2982 kB, 216 requests | 907 kB, 153 requests | 18.7 s | 7.8 s |

The same check has fixed limits (463 / 420 / 960 kB) and fails when a page grows.

## How to take things back

| What | How |
|---|---|
| The look | one person: Account → Appearance → "As before"; everybody: `DEFAULT_LOOK` in `frontend/src/app/core/theme.ts` |
| New pages as documents | "New page" still offers the kinds with modules |
| One place for people, time, messages, groups | `frontend/src/app/shell/places.ts` |
| Names in the entrance only for those who lead | `NAMES_FOR` in `frontend/src/app/groupspace/people.ts` |
| Everything | website `510577e1d` (docs/), service `ee8d0c671` (backend/) |

More in [DECISIONS.md](DECISIONS.md), at the end of each point.

## Live

Second deployment on 2026-12-29: **service** from `5ffc68beb` (backend/), then **website** `021da2e73` (docs/). Before each step the live site
was opened as a visitor on phone and computer size: start page, a public page, a learning page, Cogita, sign-in, and after it also
`#/moje` and `#/dolacz`. No error in the console, `/health` answers.

Not looked at on the live site: anything behind the sign-in, because that needs an account there. It was tested with the same program on
this computer with a test database: every address of [the inventory](../orbis/INVENTORY.md) with the new website and the new service; the
website of before with the new service in its Library, Lexicon, earlier worlds, Scriptorium, public and signed-out addresses (installed
Android apps are such older websites; the apps themselves were not tried).

To go back: a new commit that restores `docs/` from `510577e1d`; only if that does not help, publish `backend/` from
`ee8d0c671`. The website first: the new website was not tried with the older service.

## Left

- The arrow of the language choice under the sign-in lies on the word when the text is long: put right after the deployment, comes with the next one.
- Four links at the foot of the start page (`rc/kontakt`, `rc/o-nas`, `rc/biblioteka`, `rc/przejrzystosc`) lead to pages that do not exist, and the
  buttons at the top of the Hortus Dei page overlap on a phone. Both are content of the owner's pages and were so before.
- The older drawings, slides and laboratories are still several tools: decision 8.
- A calendar task has an owner, but cannot be given to a person or a position. The entrance therefore shows readers only tasks of their own.
- Who comes to a meeting is asked by a form, not at the appointment itself.
- The starting point for an event, the main page made in a group's settings and "after the event" are public at once, as before; other new pages
  start as drafts.
- The name of a form is sealed: a visitor sees only what the author wrote above it.
- Title, lead and look of a page have no protection against two people changing them at the same moment (the content has).
- An animator who came by link with an account sees the conversation but writes only after a leader has confirmed them; the page says so.
- Still under 44 px: small links inside the older page cards.
- The person window does not find bookings made only by name: decision 9.
- The Lexicon asks `/api/intake/<area>` and a visitor of a page with a form asks `/api/area/<area>/key`: both may answer 404 in the console,
  nothing is broken.

## Uncertain

- A real phone, a real finger (long press in the Lexicon) and a real upload from a phone were not tried, only a browser in phone size.
- Offline start of the Android app with the parts now loaded when needed: the parts lie inside the app, but it was not tried on a device.
- Checks with a time limit fail on a busy computer and pass alone (map, spacing, singing studio).

## For whoever goes on

Sample data and pictures: `frontend/scripts/face-data.mjs`, `face-shots.mjs` (service on a local test database only). Every new part has its
check: `app-group-home`, `app-page-doc`, `app-connected`, `app-weight`, `app-leaving`, `app-missing-part`; in the service `EntranceChecks`, `PageMarkChecks`.
