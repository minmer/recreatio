# Answers of the owner to the ten decisions, and one addition

2026-12-29. They answer `documentation/recreatio/entscheidungen.html` and PLAN.md, number for number. "How to decide" and all limits of RECREATIO-ORDER.md stay valid. Things marked **(idea)** are suggestions, not decisions.

This file gives no permission to push, deploy or publish. That comes only from the owner's message in the session.

## Order of work

1. **Build first:** 1 (the look, quieter), 3 (files), 7 (earlier worlds, with progress), 10 (names)
2. **Then build:** 4 (links), 2 (existing pages), 9a (bookings of a person), 11 (checking the signed record), 6 (bin, not urgent)
3. **Concept only, then show it:** 8 (one tool), 9b (forms and bookings), a new key when somebody leaves (GROUP-RULES.md, section 9)
4. **Wait for the owner:** 5 (names in a group, areas and roles: see GROUP-RULES.md; the word for a group)

If migrations are needed, collect them into as few as possible, only adding. The owner runs them. Until then the parts that need them stay hidden.

## Build

**1 The look: "Szlak" stays, but quieter.** The owner has seen it. The two other directions are clearly weaker for him. The idea and the meaning of the trail stay. What disturbs him is that one sees the trail too much as a trail. It should be felt, not shown.

What stays, because it has a meaning: every group has its colour, everywhere the same; one sees what comes next and how far it is; whatever has an order is a path with stops; every place has its own head.

What makes it too loud today, seen in `vorher-nachher.html`:

- **The pointed board is on nearly everything:** "New", "Sign in", "Share", "Reply", every group and every link in a list. If everything is a signpost, none points the way.
- **The mark white, colour, white looks like a flag,** many times in one list. The large one in white, red, white on the sign-in page is easily taken for the flag of a country.
- **Contour lines** lie behind the head of nearly every page, also in the calendar.
- **The words tell the picture once more:** "Twoje szlaki", "Następny postój". Say plainly what is meant: your groups, next.
- Several of these signs stand together on one screen, with thick lines and large fields of strong colour.

What to achieve: somebody who has never walked a marked trail sees a calm, well-made application with a character of its own and misses nothing. Somebody who has, smiles after a while. On one screen at most one thing speaks clearly in the language of the trail. **(idea)** A pointed form only for the one next step; ordinary buttons and lines everywhere else; the mark becomes a narrow line or a small point in the colour of the group; contour lines only at the head of a group or a public page, and fainter; thinner paths.

It must not become the old look again, beige boxes of the same weight, or any other application. Contrast, large type and dark mode stay as good as they are.

How: draw two degrees, "quiet" and "very quiet", on the same six screens (start page, calendar, entrance of a group, public parish page, sign-in, a list), on phone and computer. Build the one you find better for the whole application, and show the owner both beside the present state. The change belongs into the shared parts (`ui/look`, `ui/trail`), not into single pages.

**3 Files of limited pages: with the check.** A file is given only to those who may see the page. Files on public pages stay public, as today. Installed apps and old links to public files keep working. Follow your plan in `documentation/common-goal/open-gaps-2026-12-29.md`. Prove it by calling the service directly as a stranger, as a member and as a former member.

**7 Earlier worlds: transfer one after the other, and the learners' progress must come along.** This is the most important point of all for the owner.

- PLAN.md says that progress goes along as it does today. That is not so: `orbisTransfer.progress` tells people that everybody starts afresh in Orbis, and the Orbis order said that learning states are not transferred. **That rule is now changed by the owner.**
- What there is to build on: every earlier answer is stored with question, direction, how right it was and when (`cogita/learn.ts`), and the transfer keeps the way from every old question and group to the new one (`orbis/transfer/keep.ts`).
- What has to be achieved:
  - Whoever knew something in the earlier world knows it in the new one, as well as before and with the same fading. Whoever has conquered a tower keeps it.
  - Nobody can read a learner's answers who could not read them before.
  - It works for a learner with an account, with a personal link, and without an account in the same browser.
  - Doing it twice counts nothing twice. It can be undone. The earlier world and its answers are never changed.
  - What has no counterpart in the new world is named, not silently dropped.
  - A trial shows before and after, per tower, before anything is written.
- **(idea)** The learner's own browser does it when the new world is opened for the first time.
- Then the list of all earlier worlds with their state, and the menu entry that disappears when the list is empty.
- Show all this with an invented world and invented learners. Science and Chemia have real learners: do not touch them. The owner transfers them himself after he has seen it.
- Until it is built, the transfer window must say clearly, before the button, that progress does not come along yet.

**10 Names: Latin only.** Bibliotheca, Lexicon, Orbis, Scriptorium, Cantorium and Cogita are proper names. No plain word below them that says what they are, neither in the menu nor on the overview of Cogita. **(idea)** What one can do there is explained inside, as long as a part is still empty.

**4 Links: one dialog with defaults.** As in your plan: first for whom, then sensible defaults. Every default can be changed each time. Links to files that are sent by SMS stay as they are: only an expiry date, opened as often as one likes. Links already sent do not change.

**2 Existing pages: see it first, then change it completely.** The owner wants to look at any old page in the new form. If he confirms, the new page takes over fully: address, menu, links from other pages, forms with their answers. With one press back to the old one. Nothing changes without his confirmation, page by page. Pages that cannot be copied today, for example sealed ones, are named with the reason.

**9a Bookings in the window of a person: only certain ones,** tied by account, link or by hand. Never by name. Mass intentions stay in the Mass book.

**6 Deleting pages: a bin for 30 days,** as in your plan. Not urgent. Say what happens to pages below a deleted one before it is deleted.

**11 The signed record is checked regularly** (new, not on the decision page). `app.change` and `app.takedown_ledger` are chains: every entry is signed and carries the fingerprint of the one before. While the service runs, nobody checks `app.change`; only the tests do. And whoever has full access to the database could cut off the newest entries without anybody noticing.

- **Check:** a regular run recomputes the chains: fingerprints, order, signatures. It only reads. It repairs nothing and deletes nothing.
- **A second place:** the state of the chains is kept regularly outside the production database, where somebody with access to that database cannot change it. There is one chain for each thing, so one fingerprint over the newest entries of all chains is needed, not only one per chain. The next run compares with it and notices when something at the end is missing.
- **Which place** is best is for you to find out. **(idea)** The browser of the owner or of leaders keeps the last fingerprint it has seen, as PEOPLE-AND-GROUPS.md, section 15.2 suggests; or a file outside the server. A fingerprint must not reveal names, contents or who did what. If the place needs an account, a password or something the owner has to set up, prepare it and tell him.
- **What the owner sees:** one quiet line for the operator: last checked when, everything in order. If something is wrong: which thing, from which entry on, in plain words. Entries from before that do not fit are reported, not put right.
- Prove it with a test database: an entry changed, one removed from the middle, one cut off at the end, a whole chain gone. All four are found.
- Not part of this: bringing appointments, tasks, library and Cogita into the record.

## Concept first

**8 One tool for everything that moves.** The owner wants one way: graphic elements are thought through once, faults are found once, and everything is used again everywhere. Simple things must be simple in it, and difficult things possible: from one small drawing to a whole presentation, and small templates that are used inside presentations.

- His example is what he sees in the sermons and finds good already. Behind it stands `pages/motion/LiveDrawing`, not `pages/presentation`. Look at both, and at slides, layers and the laboratories, and say what the common ground should be and why.
- Say also what should *not* be merged, for example the calculations of the laboratories.
- The result is a concept of at most three pages with steps, each of which is useful by itself, and one small sample to try. Nothing is rebuilt before the owner has said yes. Everything made with the old tools keeps playing.

**9b Forms and bookings.** The owner sees that entering through a form and booking something are very similar, and would like one structure for such things. A form can already contain the step of choosing an appointment.

- Look at everything of this kind: entries of forms, bookings, sign-ups for dates, places in a meeting, requests to join a group.
- Say what they share (who, for what, when, waiting or confirmed, which information is given and who sees it) and what must stay different. A place that only one person can have must be given at once by the service.
- One or two pages with a recommendation. Existing entries are not moved.

## Waiting for the owner

**5 Names in a group, areas and roles, the word.** The rules stand in GROUP-RULES.md: who can enter, what one brings along, who sees it, and that a role decides which areas somebody has. If this file lies beside this one, the owner has released it: then build it after the points under "Then build". If not, wait. Until then it stays as it is: names only for those who write or lead. Do not build anything that makes such rules harder later.

The owner also prefers the word "area" (Bereich) for the place and "group" for the people in it. Do not change words yet, and do not spread the word "group" further.
