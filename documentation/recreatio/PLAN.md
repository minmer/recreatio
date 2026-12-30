# What waits for the owner's decision: the plan

The questions stand with pictures and samples in [entscheidungen.html](entscheidungen.html) (German). Number for number, so that work can begin as soon as an answer is there. For every step: all checks as before, old addresses keep working, nothing is moved without a trial.

**1 The look.** Done 2026-12-30: "Trail" stays, quieter (R15).

**2 Existing pages.** Built 2026-12-30 (DECISIONS.md R18): the page changes over in place, with one press back.

**3 Files of limited pages.** Built 2026-12-30 (DECISIONS.md R17). Before the service is deployed the owner runs `backend/Api/Sql/diagnostics/page-files.sql` (it only reads) and looks at its second list.

**4 Rules for links.** Built 2026-12-30: one dialog, first for whom, then defaults that can be changed (DECISIONS.md R22).

**5 Names in a group.** Built: names for those who write or lead, numbers for readers (one constant in `groupspace/people.ts`). *First names for all:* the same place, first word of the name, small. *All names for all:* the constant. Writing stays after a leader has confirmed the person; writing at once by link would need a key to sign with (design and independent review first).

**6 Deleting pages.** Built 2026-12-30 (R20); waits for migration 0169 and is hidden until then. Open: the menu of a page with limited access is sealed, so the question before deleting cannot name it; the entry is hidden in the browser.

**7 The earlier worlds. Built 2026-12-30.** The transfer exists (Orbis, import page, trial run and undo). Lexicon → earlier worlds lists all of them with their state: not in Orbis yet, in Orbis since when and where, or put aside; the menu entry goes when all are put aside. **The learners' progress comes along:** when somebody who learned there opens the new world, their own browser compares both worlds tower by tower and offers to take along what they know and the conquered towers, as strong as they are and fading the same way; it can be taken back, and the earlier world never changes ([DECISIONS D85 to D90](../orbis/DECISIONS.md)). The owner takes the worlds with real learners across, one after the other, after having seen it.

**8 One tool for things that move.** Concept in [CONCEPT-MOTION.md](CONCEPT-MOTION.md) with a sample to try; nothing is built before the owner's yes.

**9 One person.** a: built 2026-12-30 (R19); noting by hand waits for migration 0169. b: concept in [CONCEPT-SIGNUPS.md](CONCEPT-SIGNUPS.md), nothing built.

**11 Checking the signed record.** Built 2026-12-30 (DECISIONS.md R21). The very first check on the server shows one notice ("no earlier state to compare with"): confirm it once.

**10 The names.** Done 2026-12-30: the Latin names stand alone, an empty part explains itself (R16).

## Later, without a question

- Splitting the largest files (`MapView.tsx`, `LiveDrawing.tsx`, `cogita/json.ts`) when work is done there anyway, not for the number alone.
- `WorldMap.tsx` and `LandscapeView.tsx` go when question 7 is finished: they draw earlier worlds.
- An "archived tasks" list with bringing back (service: `Calendar/Tasks.cs`).
