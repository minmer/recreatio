# What waits for the owner's decision: the plan

The questions stand with pictures and samples in [entscheidungen.html](entscheidungen.html) (German). Number for number, so that work can begin as soon as an answer is there. For every step: all checks as before, old addresses keep working, nothing is moved without a trial.

**1 The look.** Done 2026-12-30: "Trail" stays, quieter (R15).

**2 Existing pages.** Built 2026-12-30 (DECISIONS.md R18): the page changes over in place, with one press back.

**3 Files of limited pages.** Built 2026-12-30 (DECISIONS.md R17). Before the service is deployed the owner runs `backend/Api/Sql/diagnostics/page-files.sql` (it only reads) and looks at its second list.

**4 Rules for links.** One dialog (`links/Share.tsx`) used from `AccessLinks.tsx`, `people/GroupRoles.tsx`, group blueprints, classes, communities. It asks for whom; from this follow days and number of uses: person 30 days once; group a day named by the leader, at most a year; child or parent end of the school year; everybody without an end, reading only. The format of links and links already sent stay as they are.

**5 Names in a group.** Built: names for those who write or lead, numbers for readers (one constant in `groupspace/people.ts`). *First names for all:* the same place, first word of the name, small. *All names for all:* the constant. Writing stays after a leader has confirmed the person; writing at once by link would need a key to sign with (design and independent review first).

**6 Deleting pages.** Migration (adds only): `slug.deleted_at`, `slug.deleted_by`. Service: put aside, bring back, remove for good after 30 days by the daily job; every public answer skips what is put aside. Interface: in the editor under More, and a list "Bin" in Pages. The address stays reserved for the 30 days. Check: address, menu, search, links from other pages, sealed files, forms (answers are never deleted with a page).

**7 The earlier worlds.** The transfer exists (Orbis, import page, trial run and undo). Missing: a list of all earlier worlds with their state (not yet, transferred, put aside) in Lexicon → earlier worlds, and hiding the menu entry when the list is empty. Learners' progress goes along as it does today in the transfer.

**8 One tool for things that move.** Concept in [CONCEPT-MOTION.md](CONCEPT-MOTION.md) with a sample to try; nothing is built before the owner's yes.

**9 One person.** a: built 2026-12-30 (R19); noting by hand waits for migration 0169. b: concept in [CONCEPT-SIGNUPS.md](CONCEPT-SIGNUPS.md), nothing built.

**11 Checking the signed record.** Built 2026-12-30 (DECISIONS.md R21). The very first check on the server shows one notice ("no earlier state to compare with"): confirm it once.

**10 The names.** Done 2026-12-30: the Latin names stand alone, an empty part explains itself (R16).

## Later, without a question

- Splitting the largest files (`MapView.tsx`, `LiveDrawing.tsx`, `cogita/json.ts`) when work is done there anyway, not for the number alone.
- `WorldMap.tsx` and `LandscapeView.tsx` go when question 7 is finished: they draw earlier worlds.
- An "archived tasks" list with bringing back (service: `Calendar/Tasks.cs`).
