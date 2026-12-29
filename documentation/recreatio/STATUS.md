# The whole of REcreatio: status

Order: [RECREATIO-ORDER.md](RECREATIO-ORDER.md). It was carried out after the Orbis order ([../orbis/STATUS.md](../orbis/STATUS.md)).

## What the owner has to do

1. Open [entscheidungen.html](entscheidungen.html) in a browser, choose, copy the answer at the end and send it. Nothing hangs on it: what is
   recommended there is either built already or can wait. The complete version was given to the owner as a private page.
2. Nothing in the database: this order needed no migration.
3. The Android app was not published. Installed apps go on working with the new service; a new version of the app (`deploy.bat app`) brings the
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

Being deployed on 2026-12-29. Before: website `510577e1d` (docs/), service `ee8d0c671` (backend/).

## Left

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
check: `app-group-home`, `app-page-doc`, `app-connected`, `app-weight`, `app-leaving`; in the service `EntranceChecks`, `PageMarkChecks`.
