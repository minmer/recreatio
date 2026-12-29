# What waits for the owner's decision: the plan

The questions stand with pictures and samples in [entscheidungen.html](entscheidungen.html) (German). Number for number, so that work can begin as soon as an answer is there. For every step: all checks as before, old addresses keep working, nothing is moved without a trial.

**1 The look.** Stays as it is: nothing. *As before for all:* `DEFAULT_LOOK = 'classic'` in `core/theme.ts`. *Wyspy or Kronika:* a third entry in `LOOKS`, tokens and shapes in `ui/look/<name>.css` after the prototypes, the parts of `ui/trail/` keep their names and get the new drawing; pictures of the twelve screens with `scripts/face-shots.mjs`; contrast check in `app-group-home-check` and `app-page-doc-check` for the new colours.

**2 Existing pages.** The tool exists (`pages/doc/docCopy.ts`): a copy as a draft only the author sees. Missing for "one after the other": an exchange of address between draft and old page in one press, with the way back (both pages keep their content; only `slug` changes places). Check: the old address shows the new page, forms keep one list of answers, the old page can be put back.

**3 Files of limited pages.** Medium effort, no data is changed, old apps go on working. The plan lies on the owner's computer: `documentation/common-goal/open-gaps-2026-12-29.md`.

**4 Rules for links.** One dialog (`links/Share.tsx`) used from `AccessLinks.tsx`, `people/GroupRoles.tsx`, group blueprints, classes, communities. It asks for whom; from this follow days and number of uses: person 30 days once; group a day named by the leader, at most a year; child or parent end of the school year; everybody without an end, reading only. The format of links and links already sent stay as they are.

**5 Names in a group.** Built: names for those who write or lead, numbers for readers (one constant in `groupspace/people.ts`). *First names for all:* the same place, first word of the name, small. *All names for all:* the constant. Writing stays after a leader has confirmed the person; writing at once by link would need a key to sign with (design and independent review first).

**6 Deleting pages.** Migration (adds only): `slug.deleted_at`, `slug.deleted_by`. Service: put aside, bring back, remove for good after 30 days by the daily job; every public answer skips what is put aside. Interface: in the editor under More, and a list "Bin" in Pages. The address stays reserved for the 30 days. Check: address, menu, search, links from other pages, sealed files, forms (answers are never deleted with a page).

**7 The earlier worlds.** The transfer exists (Orbis, import page, trial run and undo). Missing: a list of all earlier worlds with their state (not yet, transferred, put aside) in Lexicon → earlier worlds, and hiding the menu entry when the list is empty. Learners' progress goes along as it does today in the transfer.

**8 One tool for things that move.** Stays: nothing. *Two run out:* take `layers` and `physics` out of `pages/doc/DocAdd.tsx` and `pageParts` offers; players stay. *One tool:* own order with a concept first: one stage (`ui/stage/`), one sequence of steps, one set of handles; the documents of `pages/motion`, `pages/presentation`, `pages/slides`, `lab/` are read by it and written back in their own form until all are moved.

**9 One person.** `people/`: a section "Bookings" that shows only bookings tied to the person (account, link, or chosen by hand in the office), with the same right as the bookings view. No matching by name. A button "belongs to this person" in the booking for the office. Intentions stay in the Mass book.

**10 The names.** *With a plain word below:* `cogita/cogitaPlaces` entries get `says` in the menu too (`shell/WorkspaceFrame.tsx`), words are there in `cogitaMenu.json`. *Plain words only:* the same, other word first. Addresses never change.

## Later, without a question

- Splitting the largest files (`MapView.tsx`, `LiveDrawing.tsx`, `cogita/json.ts`) when work is done there anyway, not for the number alone.
- `WorldMap.tsx` and `LandscapeView.tsx` go when question 7 is finished: they draw earlier worlds.
- An "archived tasks" list with bringing back (service: `Calendar/Tasks.cs`).
