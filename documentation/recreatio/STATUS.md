# The whole of REcreatio: status

Order: [RECREATIO-ORDER.md](RECREATIO-ORDER.md). It is carried out after the Orbis order ([../orbis/STATUS.md](../orbis/STATUS.md)).

## What the owner has to do

Nothing yet.

## Where things stand

| Stage | State |
|---|---|
| 1 Look at everything | read: [INVENTORY.md](INVENTORY.md), [MODULES.md](MODULES.md), [GROUP-ACCESS-TODAY.md](GROUP-ACCESS-TODAY.md), [THINGS.md](THINGS.md) (main things, two homes, missing links, the 15 changes that help most); still to do: use the finished state as the five people |
| 2 A face of its own | the look "Trail" stands in the whole app (`ui/look`, `ui/trail`, R4): start page, sign-in, public pages, group, calendar, conversations; the other two directions exist as prototypes for the decision page |
| 3 Access for a group | being built (`groupspace/`, R1, R2) |
| 4 How pages are made | being built (`pages/doc/`, R3) |
| 5 Lighter | being built (texts by part, lazy views, `scripts/app-weight-check.mjs`) |
| 6 Tidy the code | — |
| 7 One order, decision artifact | the safe changes of THINGS.md section 7 are being built; artifact — |
| 8 Connect and finish | — |

The old look: Account → Appearance → "As before"; for everybody `DEFAULT_LOOK` in `frontend/src/app/core/theme.ts`.

Pictures of twelve screens with invented content: `frontend/scripts/face-data.mjs` and `face-shots.mjs` (service on a local test database).

## Found on the way, to be put right

- `#/moje`: the button "Group" does nothing, groups from blueprints show no names of roles, members with an account are told they hold no link.
- The starting point for an event copies date and place as text; moving the date leaves both wrong.
- `links` makes dead inner links out of https addresses. Event dates are always written in Polish form.
- Program and library text show a network failure as "nothing" or "gone".
- Everything in INVENTORY.md section 3 and 4.
- Service: files of a page with limited access are served to anybody who knows their id, unless sealed (`Pages/PageImage.cs`). Rights: look closely before changing anything.
- An animator who came by link with an account may "write" in the group, but its conversation only lets them read (link roles cannot sign).
- The module "events" shows a card only if the event has a public main page, and does not tell the author why it is empty.
- The Lexicon asks `/api/intake/<area>` and a visitor of a page with a form asks `/api/area/<area>/key`: both answer 404 in the console, nothing is broken.
- An Orbis world whose entries belong to another collection says "creation not finished" instead of the real reason.
