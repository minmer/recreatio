# The whole of REcreatio: decisions

For every problem: how it is today, the ways considered, the one taken, how to take it back. Facts behind them: [INVENTORY.md](INVENTORY.md), [MODULES.md](MODULES.md), [GROUP-ACCESS-TODAY.md](GROUP-ACCESS-TODAY.md).

**R1 A group's entrance.** Today it takes about 17 actions and 4 more per position, and goes stale with everything new.
Ways: (a) every group has its entrance by itself, at `#/moje/<group>`, built from what the group has; (b) a "space" as a page module on an address of its own; (c) the workspace becomes a set of spaces, the owner's the largest.
Taken: (a) as the one mechanism, (b) only as a door: a page can show the same thing under a beautiful address. Reasons: no setup, right for groups that exist already, never stale, rights come only from the group. (b) alone would be a second configuration that can contradict the rights. (c) would rebuild everything that works, and links need a second entrance anyway; it stays possible later, because (a) is its first piece.
`#/moje` is the list and the switch between groups. Old apps show the old list there, never an error. Without a migration.

**R2 Asking to be let in.** A small form without a role that carries the person's role; a leader approves with the way of joining that exists. Two steps on each side. A stored "declined" or a waiting list would need a migration and is left out.

**R3 How pages are made.** Today 61 kinds on a grid for three widths; a parish page takes about 47 steps.
Ways: (a) a document over the ordinary parts: reading order, full width, a mark in the layout of each part; (b) one module that holds the whole document; (c) a page that builds itself from a group, an event or a parish.
Taken: (a) as the base, with (c) as its starting points. Reasons: the service keeps seeing forms, reports and rights; installed apps show a readable page; sealing, import and export go on. (b) would be blind for the service and empty in old apps; (c) alone leaves no freedom.
An author sees about ten things (text, pictures and files, date, form, group or event, library text or song, world, contact, map, drawing) instead of 61. Underneath the present kinds are written on.
Existing pages stay as they are; a copy in the new form is made as a draft of its own.
A new page and a copy are seen by nobody else before their author presses "Publish" (`DraftLine`); a page started from a group can be for its people at once. Pages made in one go with an event (starter, main page of a group, "after the event") and by JSON import are open as before.

**R4 The look.** Today (pictures of twelve screens, phone and computer, light and dark): everything is a white box of the same weight on beige; half of a public page is empty; on the phone the first screen of the calendar shows seven names of calendars and not one appointment; "Ahead of us" says there is nothing although a procession is six days away; nothing shows what belongs together.
Ways, each built on the same four screens with the same invented content: (a) **Szlak** (trail): Polish trail marks (white, colour, white), signposts with a point that say what comes next and how far it is, a path with stops for everything that has an order, contour lines; typeface Overpass, drawn after road signs; (b) **Wyspy** (islands): the ridges of the Beskid Wyspowy in the mist, every group with a ridge of its own, Bona Nova; (c) **Kronika** (chronicle): a printed page without boxes, large type, the colour of the church year, Brygada 1918.
Taken: (a). Its shapes have a meaning and not only a mood: the colour of a trail belongs to a group and stands wherever something of this group stands; the signpost answers "what next"; the path answers "where am I". It joins parish and worlds, because both are places on one map, it is understood at fourteen, and it is the lightest (shapes in CSS, one typeface). (b) is a picture that says nothing about the content, (c) reads best but suits a paper more than a tool.
From (c) comes one thing: times and days are set large, where the time is the matter itself.
To take it back: Account → Appearance → "As before", for everybody `DEFAULT_LOOK` in `core/theme.ts`. Pages with a design of their own keep it.

**R5 Details of the entrance (R1, R2).** What a group has is asked in one place (`people/things.ts`), for an account, a link or a seat; new kinds of things register there and then stand at the entrance and in the group window. What somebody may not see is left out, a missing network is said. The road with large steps appears only with 3 to 9 steps on different days. Asking is an ordinary sealed form of the group; a leader opens it once per group, because a controller of the data must be named. Letting in gives the certificate that existed before (read or write). A link never gets more rights than it had; who came by link and wants to write is approved by name.
To take it back: `#/moje` stays the list; the button "Entrance" in `areas/AreaPage.tsx` and the links of new groups lead back to the area page.

**R6 Details of the pages (R3).** One mark per part (`layout.doc`) is enough. A page belongs to an event when it is its main page or bears its name. A repeated date stands once, with "then …". A copy of an old page gets its own content but keeps the one form with its one list of answers; sealed pages are not copied, because their files open only with their own key. The year is left out for dates closer than about 200 days. JSON: `"mode": "document"`.
To take it back: "New page" offers the kinds with modules as before; old pages were not changed at all.

**R7 What belongs together is connected.** An appointment shows its group, page, conversation and forms; "New" offers what people make (appointment, task, conversation, page, event, group, form); remarks of learners and people waiting for a key are shown; an alert opens the exact thing; groups, communities and roles are three choices on one page; the rare tools stand together under "More tools". All old addresses work.
To take it back: each is one component (`calendar/EventLinks.tsx`, `cogita/Remarks.tsx`, `notify/waitingKeys.ts`, `shell/PlaceSwitch.tsx`, `account/MoreTools.tsx`).

**R8 Lighter.** Ways: (a) a second small program for public pages; (b) loading texts and views in parts from the one program; (c) pages built on the server. Taken: (b). (a) would be a second program to look after, (c) cannot open sealed content. The build finds by itself which words belong to which part, so nobody has to keep a list, and `app-weight-check` fails when a page grows.

More parts that are loaded later also means: a window left open during a deployment asks for files that are gone. Such a part gets one more try, then the page is loaded anew once by itself, then plain words say what helps (`core/missingPart.ts`, `shell/ViewGuard.tsx`).

**R9 One place for one question.** Today people, time, messages and groups were spread over 13 entries of the menu.
Ways: (a) fewer views, merged into one each; (b) the views stay, one entry in the menu leads to each place and a strip above the title offers what belongs to it; (c) a menu everybody arranges alone.
Taken: (b). People: everybody, phone, register. Time: calendar, tasks, bookings, Masses. Messages: chats, SMS. Groups: all, communities, roles. Only what somebody really has is offered, and with one choice there is no strip. (a) would have broken addresses and habits, (c) leaves the work to the user. What had a short way before keeps it (SMS in the phone's bar; bookings and Masses in the parish block).
To take it back: `shell/places.ts` (an empty list for a place removes its strip).

**R10 One word for one thing.** "Area" and "group" meant the same: now group / Gruppe / grupa everywhere. What somebody sends through a form is an entry / Anmeldung / zgłoszenie; a report about content is report / Meldung / skarga; a learner's flag on a card is note / Hinweis / uwaga. JSON keys, addresses and names of formats did not change.
To take it back: only words in `frontend/src/locales`, one commit.

**R11 What a tab remembers leaves with the account.** Lists of people, opened names and search lists stayed in the memory of the tab after signing out, until it was closed. Now every module that keeps something says how to forget it (`core/leaving.ts`), and a check fails for a new one that does not.

**R12 What readers see in an entrance.** Many groups are minors. Ways: (a) everybody sees every name, as in a class list; (b) names for those who write or lead, numbers and the leaders' names for the others; (c) first names for all.
Taken: (b), because a name once shown cannot be taken back; the owner is asked (decision 5). The same for work: readers see their own tasks, not "book the bus". The first page of a link is a welcome with one signpost, no longer a technical page. "New group" puts the link for members first and warns at the leaders' link; the parents of a class are a tick that says what it means.
To take it back: `NAMES_FOR` in `groupspace/people.ts`.

**R13 A page is seen when it is ready.** New pages and copies start as drafts and are published with one button that says who will see them; the starting point for an event stays public at once, because its signpost would lead nowhere. Pages save by themselves, therefore: a page that could not be loaded is never taken for an empty one, and whoever saves over somebody else's change is asked (a mark of the parts, `pages/partsSaver.ts`).
To take it back: `seenBy` in `pages/doc/DocStart.tsx` (what is chosen at the beginning).

**R14 Lists begin with the content.** The Lexicon shows each entry with its meaning, a table only when columns are wanted; rare tabs of the Scriptorium stand under "Tools"; the account begins with language, look and security.
To take it back: `asList` in `cogita/EntityList.tsx`; the tabs in `scriptorium/ScriptoriumView.tsx`.

**R15 The look, quieter.** The owner keeps "Trail" and wants it calmer: at most one thing on a screen speaks the language of the trail.
Before, on one and the same screen: pointed buttons, pointed boards with a black frame for every row, the white, colour, white mark in every list, thick rings, contour lines, a strong field behind the name.
Two degrees were drawn on the same six screens (start, calendar, entrance of a group, public parish page, sign-in, a list), phone and computer: (a) **quiet**: a list is a list with a narrow line in the colour of the group; only the next step has a point; a path is a thin line with small points; the name of a place stands on a light wash of its colour over the contour lines; signing in has one fine path; (b) **very quiet**: the same without point, wash and contour lines, dots as marks, a light menu.
Taken: (a). (b) is calm too, but a place loses its head and the next step looks like every other box; what is left could be any app.
With it: the calendar shows a group in the same colour as everywhere else (`calendar/hue.ts`: calendars of one group differ by a small step), and words that belonged to the picture became plain ones ("Your groups" instead of "Your trails").
Pictures of the six screens before and in both degrees: [look.html](look.html).
To take it back: `ui/look/trail.css` and `ui/trail/trail-kit.css` of `02874d9a9`; one person: Account → Appearance → "As before".

**R16 The five names stand alone.** Bibliotheca, Lexicon, Orbis, Scriptorium, Cantorium and Cogita are proper names; no plain word below them, neither in the menu nor on a first page. What one can do in a part is said there as long as it is empty, and disappears with the first entry.
To take it back: the condition beside the `lede` texts in the five first pages.

**R17 A file goes to whoever may open its page.** Pictures, films and documents of a page follow the rules of the page.
Ways: (a) every request for a file carries the session; (b) an address with a mark that says for whom it was made, asked anew each time; (c) as (b), but the mark alone opens the file until it ends.
Taken: (b). (a) does not work for people who came by a link and have no account; with (c) somebody who was removed would keep the files for hours. Public pages stay as fast as before.
A page may show a file of another page only if the person saving may open that page. What is already stored stays. Deleting a file says first where else it is shown.
Installed apps from before this day show the text of a sealed page without its files until they are updated.
To take it back: one commit; no data was changed.

**R18 An existing page changes over in place.** The owner wants to see an old page in the new form, confirm, and be able to go back with one press.
Ways: (a) copy the page into a draft and exchange the addresses afterwards; (b) arrange the same parts of the same page anew and remember how they stood.
Taken: (b). The new form is only another arrangement of the same parts. So address, menu, links from elsewhere, forms with their answers, who may read and edit, and the seal of a limited page are not touched at all, and there is nothing that could get lost between two pages. It also works for sealed pages, which could not be copied. Looking (`…?nowa=1`, only for whoever may edit) changes nothing; "Take it" writes twice (parts, then form), so a break in between leaves the old page standing. Each part remembers where it stood; the way back needs no time limit. What was written since stays, what was added stands below, what was removed stays away. In the list of pages "Pages in the older form" goes through them one by one. The copy into a draft is gone.
Named with the reason: a page without parts, a part that is too full to remember its place, a page that does not open on this device.
To take it back: one press per page.

**R19 Bookings in the window of a person: only certain ones.** Tied by account, by link, or noted by hand; never found by a name. Only what still counts, of the last year and ahead, and only from places whose bookings the viewer sees anyway.
"By hand" could mean (a) the booking becomes theirs, or (b) the office notes whose it is. Taken: (b), because (a) would hand somebody a booking with the right to give it back, only because the office sorted its list. The note waits for step 0169; until then the button is not there. Mass intentions stay in the Mass book.
To take it back: `bookings/personSection.tsx` and its line in `people/sectionsAll.ts`.

**R20 A bin for pages, 30 days.** A deleted page is seen by nobody, can be brought back for 30 days exactly as it was, and then goes for good.
Ways: (a) move the page with all its parts into tables of its own; (b) mark the address, and let every answer skip what is marked.
Taken: (b). Nothing is moved, so bringing back is one mark less and there is nothing to put together again. The mark is asked where blocked pages are asked already, so files and what stands on the page follow by themselves. An address in the bin answers like one without a page; it stays taken for the 30 days.
Before deleting, the question says what happens: pages below stay as they are unless ticked, forms close and their answers stay, which menus lose an entry, which group or event has no page then; the same for each page ticked below. Pages led by others are counted, not named; encrypted pages cannot be checked, and the question says so. Each page is signed and stands in its own history, therefore also one request per page. Not to be deleted: the start page, a page with its own domain, an address that only leads to another one.
For good: the daily job takes one page after the other and looks again, inside the same transaction, whether it still lies in the bin. What also stands on another page stays. Answers to forms are never deleted with a page.
A file passes only to a page led by the same role; a page of somebody else inherits nothing, and the question says beforehand where a file will be missing. If only a module or a card of the leader's own groups shows it, the file stays under a line without address or content, under the same rules as before (R17), until no module and no card shows it any more, whoever leads the group by then; the address of the page is free all the same.
A page with an open report, or with something blocked on it, is skipped: it stays in the bin until that is decided, and what is blocked stays blocked. One page that cannot be removed never stops the others.
A form that sends people to a page in the bin or removed goes on taking entries; the personal place then belongs to the page with the form.
Waits for step 0169; until then nothing of it is there.
To take it back: one press per page ("Undo", or "Bring back" in the bin). A service from before the bin does not know the mark and shows pages that lie in the bin again: before going back to one, bring them back or remove them for good, or do not go back. The whole: `remove` in `pages/PageEditor.tsx`, the line in `pages/SlugTree.tsx`; what lies in the bin is brought back first.

**R21 The signed record is checked every night.** The service reckons the record of changes and of blocked content again, only reading, and compares it with the state it kept from the night before.
Where to keep that state: (a) by e-mail or at a service outside; (b) a file the operator saves by hand; (c) a file beside the service, outside the database, and a second mark in the operator's browser.
Taken: (c). (a) would give data away to somebody else, (b) depends on discipline. The file and the mark hold numbers and fingerprints, no names, no contents, nothing about who did what.
In order, the operator sees one quiet line in Matters (Sprawy); if something does not fit, it stands on top with the thing and the entry, and in the bell, until the operator says "I know about this". Nothing is ever repaired or deleted. What is written and removed again between two checks is not noticed.
To take it back: the setting `RecordCheck:Enabled`.

**R22 One dialog for links that let somebody in.** About eight places made such links, each with its own days and number of people; some made them unasked, also for leaders.
Ways: (a) the same defaults everywhere without a dialog; (b) one form with all fields; (c) first for whom, the rest follows and can be changed each time.
Taken: (c), `links/Share.tsx` with the rules in `links/shareRules.ts`. One person: 30 days, once. A family or a few: end of the school year, 5 people. People I know: a day the leader names, at most a year. Everybody who gets it: the address opens nothing, the leader lets each person in by name; where that is not possible, reading only, a year. A link that lets somebody lead is never offered for everybody.
New groups no longer make links by themselves. Links already sent, links to files, SMS and the personal links of forms and seats stay as they are.
To take it back: the numbers stand only in `termsFor` in `shareRules.ts`; the whole is one commit, no data was changed.

**R23 Earlier worlds: the learners' progress comes along.** Ways: (a) everybody starts afresh; (b) the old answers are copied into the new world; (c) the learner's own browser takes along the state the learner had, as one sealed record. Taken: (c), because copied answers give other values than before and can never be taken back; the reasons and limits stand in [orbis/DECISIONS.md](../orbis/DECISIONS.md), D85 to D90. The earlier worlds have a list with their state; "put aside" folds one away, and when all are put aside the menu names them no more.
To take it back: each learner by "Take it back" in the menu of the world; a world put aside by "Back on the list".

**R24 A file in a part for one group goes to this group only.** The owner's second answer of 2026-12-30 ([GROUP-RULES.md](GROUP-RULES.md)). If only parts for a group show a file, this group gets it and whoever may change the page of the file, on public pages, on pages with limited access and on sealed ones.
Ways: (a) mark a file as "only for this group" when it is put into such a part; (b) ask each time where the file is shown. Taken: (b), because a mark would be wrong as soon as a part is changed. Two things are written down, because no page says them (migration 0170, `app.page_file_place`): which files stand where on a sealed page, told by the browser that saves it (only ids), and the group of a file that was taken out of its last part for a group. The group keeps such a file until it gets a new place; moved to a part for another group, it is that group's, whichever of the two pages is saved first. Taken out while only a page with limited access still shows it, it stays with the group and with those readers, for otherwise its address would open for everybody.
A part whose page lies in the bin, or that is blocked with its page or alone, shows the file to nobody for that time; the file does not go to everybody because of it, and is the group's again when the part is back.
"Stays public there" is taken literally: a public place that shows the file makes it public, whoever leads that place, also after the person who put it there has left the group. What protects a file is the question when it is newly named: whoever has no right to it cannot save it on a page, a module, a form or a card, neither by its name nor by its address. For files of pages with limited access the older rule stays: somebody who leads the public place must be able to open that page.
A file that stands nowhere on pages (uploaded and not used, or shown in a knowledge world, a sermon board, a mail, another site) is given out as before: of a public page to whoever knows its address.
An address with a key: the key of an account counts for such a file only together with the session of this account. For a seat or a link the address goes on counting by itself, for one to two hours; the open page asks for new ones, also when the device wakes. An older installed app, which does not ask, gets the longer key until 1 April 2027 (`PageFiles.OlderUntil`), then the same as everybody. A document that the phone app opens in another program gets a key of five to ten minutes at the tap. Other way: keys of an account that count alone for a few minutes everywhere; not taken, because the session is there in every other case.
A sealed page saved before, or later by an older app, is judged as a whole, as before, until the present app saves it once. On one that has told, a file that stands nowhere (not saved yet, or of a draft) is listed only for whoever may change the page. Other way: the browser of an editor does it at the next visit; not taken, because it would be a signed change that nobody has asked for.
Before the service goes online: `backend/Api/Sql/diagnostics/part-files.sql` (it only reads) lists the files somebody would no longer see, those in a group part that stay public because of another place, and the sealed pages to save once.
To take it back: the commits of the service; the table can stay or go (its down step), no other data was changed.

**R25 A group says what it asks for, and who sees it (the ground).** Group rules, step by step ([GROUP-RULES.md](GROUP-RULES.md)). A new group gets two protected parts: what only the administrators see, and what everybody sees who leads the group. Each has its own key, so whoever only takes part cannot open them, not even past the app. Whoever leads the group writes down what it asks for, what each answer is for, and whether the others may see it if the person agrees.
Who sees what: (a) the leader writes it, or (b) the service counts it. Taken: (b). The text comes from the rights, keys and links as they are at that moment, and names whoever nobody would expect: people from outside the group, links, an AI assistant, "open to everybody". "Only the administrators" is said only where it is true.
The questions are an ordinary form. The description itself is readable at the service, because somebody reads it before belonging to anything; therefore it says: write no names here. It is numbered; the same words again make no new version, and answers once given are never opened to more people: for that there is a new question.
A described group refuses what would go past the description: a form that lets people read the whole group, a new reader in a protected part, moving or closing the form. A protected part is never opened to everybody. The group itself can be, and then the text says so; only once somebody agreed to show their name to the others, it is refused. A part is made, moved and deleted only with its group.
Who leads is decided by the right to add and change in the group itself. Whoever takes part and can still read the part of the leaders does not count as a leader and is named. At the bare address one learns only that somebody more reads it, not who and not how many.
Classes ask what they asked before. Groups from before stay as they are.
Nothing of it shows until people can also enter through a description (the next step), and it waits for step 0170. The switch: `Entry.Live` and `enter` in `Areas/Entry.cs`.
To take it back: before the switch, one commit and the down script of 0170; it refuses while a group has parts.

**R26 Whoever takes part reads and talks; adding and changing is for those who lead or help.** Until now writing in a conversation needed the right to change everything in the group, dates included. So members of a weekly group could move dates.
Ways: (a) a fourth level "talks" between reading and writing; (b) each person speaks as themselves in the conversation of the group, and the right to change stays with those who lead or help.
Taken: (b). A new level would have to be understood by every part and every older app; a person signs already, and older apps can read it. It holds only in groups that describe how one enters; elsewhere nothing changes. Whoever left the group cannot write any more, also not with what was set to be sent later.
New weekly groups and choirs start like this together with the switch of R25; until then they are made as before (`rightsDescribed` in the two templates). In a group without a description the table says "reads", not "reads and talks": there whoever came by a link does not write. **Rights in groups that exist are not changed by anybody but their leaders:** the settings of a group show for each role what it may do, mark what is more than in a new group, and change it with one press and a question. The page "Groups" says which of the own groups have such roles; the operator has a list to run (`Sql/diagnostics/group-rights.sql`).
A change holds at once and takes away nothing on the way: old and new level are exchanged in one step. The last person who leads a group cannot give that up. A role that could only let people in loses that when its level is set; the question says so.
To take it back: a role by choosing its old level in the table; the templates by taking `rightsDescribed` out of the two files; writing as oneself by `PersonsSpeak` in `Chat/ChatRules.cs`. No data was changed, no step of the database is needed.

**R27 Nobody gets into a described group without going through the description.** By a link with an account or without, by asking, or entered by hand: on one page stands what the group asks for and who sees it, then the questions, then the decision whether the others may see the name. Answers, agreement and access come about in one step or not at all.
Ways: (a) only the new page asks; (b) every place that gives access asks for itself; (c) every such place asks one rule afterwards: who takes part now that did not before? Taken: (c), `Areas/EntryGate.cs`. It also sees ways made of two moves. While somebody gives access, others who do wait a moment; without a described group nothing of it runs.
Nobody agrees by doing nothing. Without a yes one belongs to the group all the same: the others see a number, messages go out without the name. Everybody can say yes, take it back or leave by themselves.
The published description counts. What is changed in the form afterwards is a draft for the next version, and the form gives nothing the description does not name.
If who sees what changes while somebody reads it, they are shown the new state before anything is sent; what they typed stays.
Whoever leads or helps is not asked. Whoever was in before stays. Links sent before go on opening the group for reading until the leader makes them ask. Classes ask what they asked before. An older app gets one plain sentence.
Asked with an account and let in, one gets the group to read and talk, not a position; for a position there is a link.
To take it back: `Entry.Live` and `enter` in `Areas/Entry.cs` take the pages away; groups that are described already keep their rule until their description is removed.
