# REcreatio: the main things, their homes and their links

Stage 1 of `RECREATIO-ORDER.md`. Builds on `INVENTORY.md`, `MODULES.md` and `GROUP-ACCESS-TODAY.md` and does not repeat them.

**Snapshot and limits.** HEAD `ee8d0c671` plus uncommitted work in progress (new: `pages/doc/`, `groupspace/`, `ui/trail/`, several `groupThings.ts`), so lines can move and some gaps may be closing. Read from code and locale files only; nothing was run. Presses are counted from the start page (`#/workspace`) on a computer up to the open form, without typing; `≈` = not traced to the end; `n.c.` = not checked. Paths are relative to `frontend/src/app/` unless they start with `backend/` or `locales/` (`frontend/src/locales/`). Names are EN / DE / PL.

## 1. The main things

"Menu" = sidebar. "No undo" = a question first, then gone.

| Thing | Created (presses) | Shown | Changed / removed | Linked to and from | Names, and where they differ |
|---|---|---|---|---|---|
| Group (area) | New → New group (2) or Empty group (2); Groups → New group (2); five more ways, §2 | Groups, group page, group window, People group page | group tabs; delete with preview and typed name (`areas/AreaDelete.tsx:94`); events can be archived and restored (`areas/KindAfter.tsx:83,91`) | out: chat, dates, forms, pages, links, learning; in: chat settings (`chat/ChatSettings.tsx:113`) | Group / Gruppe / grupa, but **area / Bereich / obszar** in hundreds of strings (`locales/*/areas.json` "Kind of area") |
| Person | no "add" in People; arises from form entry, link, account, membership (`people/PeopleView.tsx`, no add button) | People, person window, person page | person page; no delete of a person as such (n.c.) | sections in `people/sectionsAll.ts` | People, Person / Personen / Osoby; "person" in Roles is a key holder, in Registry a typed name in a household (`registry/Kartoteka.tsx:377`) |
| Role, position | Groups → "Roles (technical)" (`areas/Areas.tsx:259`); or by blueprint, starter, community | Roles graph, group People tab | revoke, drop holder (`backend/Api/Roles/Roles.cs:115-116`), no undo | groups, links, forms | Role / Rolle / rola; a "position" (`groups/blueprints`) is a role with a level |
| Access link | Share button, ≥6 places (§2) (≈3) | group Access tab, Groups list, overview | revoke, no undo (`backend/Api/Roles/Roles.Invites.cs:42`) | one destination (`aim`) | link; "access link", "personal link" both used in EN |
| Calendar | Calendar → Calendars → + New calendar (3) (`calendar/CalendarApp.tsx:1392`) | Calendar, pages | settings; **Archive** only (`calendar/CalendarSettings.tsx:231`); archived ones are filtered from the list (`CalendarApp.tsx:1344`): no way back seen | group, items | Calendar / Kalender / kalendarz |
| Appointment | Calendar → day or + (≈2); not in New | Calendar, start page, group, pages | editor; cancel one, end series, delete, no undo (`calendar/EventEditor.tsx:511-519`) | in: search, chat topic; out: **only people and, for office records, the Mass** (`calendar/RecordsPanel.tsx:227`) | appointment / Termin / termin |
| Mass, service | Masses (1) → dialog (`masses/MassOffice.tsx:427`) or in Calendar | Masses, Calendar, pages | same editor; cancel with reason | calendar; intentions (delete `masses/IntentionEntry.tsx:300`, no undo) | Masses and services / Messen und Gottesdienste / msze i nabożeństwa |
| Task | Calendar → Tasks tab → New (3) (`calendar/TasksView.tsx:197`); not in New | Tasks, start page, day panel | "Delete this task? Its history stays in the archive" (`calendar/TaskDialog.tsx:314`); **no view of the archive** | in: chat topic; out: nothing | Task / Aufgabe / zadanie |
| Form | New → Empty form (2); Forms → New form (2) | Forms, subpage of its page, start page | tabs; delete (`forms/FormFamily.tsx:80`, `modules/ModuleSettings.tsx:146`), bulk for unused (`modules/Modules.tsx:644`) | page, group, people, steps | Form / Formular / formularz; a form folder is "New folder" (good) |
| Submission | public page or link; office n.c. | form tabs, person window, group page | hide (reversible) or remove (`forms/FormOffice.tsx:637,641`) | person, form, seat | **entry / submission / sign-up; Anmeldung / Einsendung; zgłoszenie / wpis**. Tab `people` is labelled "Entries / Anmeldungen / Zgłoszenia", tab `entries` is "Table / Tabelle / Tabela" (`locales/*/formsOffice.json` `tab`) |
| Page | Pages → New page (2) (`workspace/Workspace.tsx:607`, uncommitted); claim an address with a code (`:538`); New → New event makes one | public address, Pages, start page, group | editor; **no endpoint or button deletes a page** (`backend/Api/Pages/Slug.cs:26-41`: claim, alias, domain, move, areas) | parts, group, links | Page / Seite / strona |
| Module on a page | page editor; or Settings → Modules → New (≈3) | page, Modules | editor, Modules; delete | forms, libraries, calendars | Modules / **Module and Bausteine** (`locales/de/app.json` vs `appearance.json`) / Moduły |
| Conversation | Chats → compose (2) (`chat/ChatList.tsx:230`) | Chats, group, seat, page | settings; remove (`chat/ChatRoom.tsx:489`); archive per account with a list | group (`chat/ChatSettings.tsx:113`) | Chats, conversation / Gespräche / rozmowy |
| Message | in the conversation | same | edit; delete and **restore** (`backend/Api/Chat/Chat.cs:69,99`) | topic → task, date | message / Nachricht / wiadomość |
| File, picture | chat composer, page editor, Library, SMS link | only inside its owner; no list of all files | page files can be deleted while used (`MODULES.md` 2.6) | page, message, library | file / Datei / plik |
| Event (a kind of group) | New → New event (2) | group kind tab, event cards, lists, calendar | kind tab; archive or delete the group | page, form, date, role | event / **Veranstaltung and Ereignis** (Ereignis is meant for the Lexicon kind) / wydarzenie |
| Library source | Bibliotheca → collection → new (≈3) (`library/LibraryView.tsx:403`) | collection, citations | editor; forget entry; delete library (`LibraryView.tsx:522`) | Scriptorium, Lexicon | n.c. |
| Lexicon entry | Lexicon → base → Entries → new (≈4) | base, search | editor; delete n.c. | Scriptorium, Library | entry / Eintrag / wpis (the same words as a form entry) |
| Orbis world | Orbis → New world (2) (`orbis/ui/OrbisHome.tsx:205`) | Orbis, group window | author view; delete by typing the name, no undo (`orbis/ui/DeleteWorld.tsx:30,46`) | group | world / Welt / świat |
| Older Cogita base | New → Learning course (2); Earlier worlds → New knowledge base (2) | Earlier worlds, Lexicon, pages | editor; delete library | group, class, pages | menu **Earlier worlds**, view title and alerts **Learning** (`locales/*/app.json` `view.learn`, `view.learnEarlier`), texts "knowledge base / Wissensbasis / baza wiedzy" |
| Class, lesson | New → New school (2) (`areas/SchoolTools.tsx:67`); class blueprint | group kind tab, class page, learner home | kind tab | school, roster form (`areas/ClassTools.tsx:322`), programs | class / Klasse / klasa |
| Sermon | Scriptorium → scriptorium → sermons (≈4) | sermon views, pages | modes; trash | Scriptorium, page modules | n.c. |
| Scriptorium work, text | Scriptorium → New work (3) (`scriptorium/ScriptoriumView.tsx:337`) | Scriptorium, pages | **trash with restore** (`ScriptoriumView.tsx:297,308`) | Library, Lexicon, sermons | text, work / Werk / dzieło |
| Cantorium studio, recording | Cantorium → studio → New session (3) (`cantorium/ui/StudioHome.tsx:51`) | studio, song page | delete with question, no undo (`StudioHome.tsx:37-41`) | song page | session / Sitzung / sesja |
| Address, household | Registry → Add address (2) (`registry/Kartoteka.tsx:220`) | Registry, person window | edit; delete, no undo (`Kartoteka.tsx:420-425`) | person (`people/contactSection.tsx:15`) | Registry / Kartei / kartoteka |
| Report, matter | only from outside: `#/zglos`, page footer, a message | Matters | decided in Matters | group controller | menu **Matters / Anliegen / Sprawy**, alert "Matters to decide / **Zu entscheiden** / Sprawy do decyzji"; "zgłoszenie" is both a report and a form entry |
| Community, unit | Groups → "Communities" → New community (3) (`areas/Areas.tsx:258`, `communities/Communities.tsx:101`) | Communities, `#/moje` | tabs, history | every unit is a group | community, unit / Gemeinschaft, Einheit / wspólnota, jednostka; a unit is called "group" elsewhere |

## 2. Two homes

| What | The places | Better home, and why |
|---|---|---|
| **New group** | starter: kind, role, chat, link (`workspace/Starters.tsx:185-202`); blueprint (`areas/Areas.tsx:418`); empty group (`areas/NewArea.tsx:48`, `Areas.tsx:274`); community wizard; school classes; "New page → group" (`pages/doc/DocStart.tsx:55`) | **Blueprint**: one atomic request, roles, links, completes what failed. The starter and "empty" become two blueprints |
| New page | list button (`Workspace.tsx:607`), claim form (`:538`), inside an empty page, New event | list button; claiming stays the rare case inside it |
| New form | Forms, New menu, module picker (`modules/PickModule.tsx:78`), form family and settings, kind tab (`areas/AreaKindPanel.tsx:838`) | **Forms**; the others should open it pre-filled |
| New conversation | Chats (`chat/NewChat.tsx:76`), group page (`areas/AreaPage.tsx:635`), kind tab (`AreaKindPanel.tsx:1055`), starter, form person (`forms/PersonAreas.tsx:98`) | one function behind all, harmless: keep |
| New calendar | calendar list, kind tab (`areas/KindTerm.tsx:302`), service form (`masses/ServiceForm.tsx:81`) | calendar list; the two others create silently and should say so |
| Access link | `links/AccessLinks` in Groups list (`Areas.tsx:290`), Access tab (`AreaPage.tsx:387`), overview (`ViewParts.tsx:423`); `ShareButton` on pages; starters; kind tab (`AreaKindPanel.tsx:1089`); group window (`people/GroupRoles.tsx:140`); communities | **One share dialog.** Lifetimes differ by door: 30 days once (`GroupRoles.tsx:140`), 90 (`Starters.tsx:195`, `AreaKindPanel.tsx:1091`), 365 (`Starters.tsx:144`) |
| Delete a form | Forms family, module settings, Modules bulk | **Forms** |
| A group's content | overview tab (`workspace/workspaceViews.ts:72-80`), group window (`people/sectionsAll.ts`), People group page, community unit, `#/moje` | **overview**, fed by the same sources as the window: today each shows a different set |
| Learning course | New menu creates a base of the old kind (`areas/kindCreate.ts:104-106`) and links to `workspace/learn/…` (`Starters.tsx:146`) | New things should be born in the current form (Orbis or Lexicon). **Owner's decision** |
| Import | 38 `<JsonPanel>` uses and the import page | **import page** as the door, panels as the field (§6) |

## 3. Missing links

| From | Cannot reach | Proof |
|---|---|---|
| Appointment | its group, page, conversation, sign-up form, material | no `viewPath`, `openGroup` or `pagePath` in `calendar/EventDetails.tsx`, `EventEditor.tsx`, `EventDialog.tsx` |
| Task | group, people's pages, conversation, appointment | no link in `calendar/TaskDialog.tsx`, `TasksView.tsx` |
| Chat topic → date or task | the thing itself: the link goes to the whole calendar or task list | `chat/TopicBar.tsx:231,236` |
| Person | bookings, intentions, pages they lead or may see, files | the person sections are contact, dates, came in, groups, forms, steps, chat, learning, notes (`people/sectionsAll.ts:8-24`) |
| Group window | tasks, pages, texts, people's steps | it loads only chat, calendar, forms, Cogita (`sectionsAll.ts:32-35`); `communities/groupThings.ts` (pages) exists but is not imported there |
| Group overview | tasks, learning, Orbis worlds, library, files | `workspaceViews.ts:72-80`; tasks and learning alerts are dropped in a group (`workspace/alerts.ts`, `scope === null`) |
| Form entry → Registry, booking → person page | n.c. | |
| Lexicon, Scriptorium, Orbis world | the group that reads it: one click back | n.c.; `orbis/ui/OrbisHome.tsx` links only inside Orbis |

## 4. Start page, "New", and what waits

**"New"** (only on the start page, hidden for who leads no page: `workspace/WorkspaceHome.tsx:100,123`): New event, New group, Learning course, New school, Empty form, Empty group (`workspace/Starters.tsx:394-396`). **Missing: appointment, task, page, conversation, world, text, booking resource.** "New group" and "Empty group" stand side by side and a third "New group" (blueprints) is on Groups.

| Waits for a person | Announced |
|---|---|
| submissions, unread chats, links joined | bell, start page, push (`backend/Api/Notifications/Push.cs:55-64`) |
| SMS to be sent by the phone | push |
| bookings to confirm, late steps, tasks, today, due learning (older), duties, office records, ending plans | bell and start page only (`workspace/alerts.ts:47-60`) |
| keys a leader's browser must hand over: people waiting for their role, chat key, renewals, virtual areas | **shown nowhere**; handled silently while some leader has the app open (`notify/notify.ts:330-344`). Until then "the person belongs and reads nothing" |
| learners' remarks on a question or slide ("wrong", "unclear") | **nowhere**: no field in `Digest` (`notify/notify.ts:97-131`); read in the exploring view, a file export or by the assistant (`cogita/importPage/TakeOut.tsx:33`) |
| questions and records an assistant writes in the review log | **no alert**; "The author sees it in the review log" (`backend/Api/Library/AiMcp.ReviewLog.cs:406`), whose only screen found is in the Orbis author view (`orbis/ui/author/AuthorView.tsx:130`) |
| due reviews in Orbis | **nowhere** (`INVENTORY.md` 3.16) |
| a class's homework, a new class session | no push; bell n.c. |

## 5. Rare in front, frequent hidden

| Thing | Proposal |
|---|---|
| Lamps beside Now in the daily block (`shell/WorkspaceFrame.tsx:111,126`) | move to "More" |
| Data transfer and AI access in the account menu (`:237-238`) | transfer to Security; AI access stays, gets a row on Account |
| Modules and Addresses as sidebar entries (`:133,201`) | tabs or links inside Pages |
| "Roles (technical)" at the foot of Groups (`areas/Areas.tsx:259`) | into the group's Access tab |
| Group overview: seven boxes that each say "none" for a new group (`workspaceViews.ts:72-80`) | hide empty boxes, offer one "add" line |
| Tab with a zero: "Addresses (0)" (`registry/Kartoteka.tsx:119`) | count only above 0 |
| JSON boxes inside calendar settings, "…" menus, page foot | one "Import and export" item per view, same place and words |
| **Hidden:** the one import page is offered only in the header of Cogita part start pages (`WorkspaceFrame.tsx:283-285`) and in search | also in the account menu |
| **Hidden:** New appointment, task, page, conversation | add to New |
| **Hidden:** Communities (footer link, `Areas.tsx:258`) | a choice in "New group" and a tab of Groups |
| **Hidden:** sharing a group (on the group page, but not from its window or People group page, n.c.) | the same Share button in all three |

## 6. Import and export

| Way | Words and order | Difference |
|---|---|---|
| Field in the part (`ui/JsonPanel.tsx`) | left: Export → Show JSON, Download; right: paste or Load file → "What will change" → its own import button; "Format description" beside it | the common form |
| Headings of that field | "… JSON — export and import" (page, area, module, calendar, library), "… as JSON" (tasks, masses, chat, lamps, roles, registry), bare "Contacts" (`locales/*/phoneContacts.json` `json.short`), "From a recording … via AI", "Import as proposals" | three patterns for one thing; "Area JSON / JSON obszaru" although the menu says Groups |
| Where it sits | settings dialog (calendar, chat), "…" menu (roles, masses, tasks, bookings, lamps), tab (communities, registry), page foot (account, addresses, notifications) | no rule |
| Import page (`importPage/`) | paste or files → Read → steps if several → choose a collection (`places.ts`, `pick`) → import | for 18 formats it is only a signpost (`go`, `importPage/places.ts:6,42-43`): calendar, page, form, masses, tasks, chat …: the person goes to the view and **must still find and open the import field** |
| Own flows | Orbis (on the import page), Cantorium session file, sermons | |
| Export | only per field; no "export everything of this group" outside the area JSON | |

## 7. The 15 changes that would help most

"Safe" = no rights, no data, no migration, easy to take back: may be built without asking.

| # | What | Why, for whom | Effort | Files | Risk | Safe |
|---|---|---|---|---|---|---|
| 1 | Appointment details show and open its group, page, conversation, form | everybody who opens a date: the next step is one press | M | `calendar/EventDetails.tsx`, `people/things.ts` | loading slows the dialog; show only what the caller can read | yes |
| 2 | "New" gets appointment, task, page, conversation; the two group entries become "New group" opening blueprints (with "empty") | leader, parish: one place to start | S | `workspace/Starters.tsx`, `groups/NewGroup.tsx` | replacing the starter drops its link and chat unless the blueprint does both | adding: yes; replacing: ask |
| 3 | Group overview shows the same things as the group window plus tasks and pages; empty boxes hidden | leader, administrator: one complete place | M | `workspace/workspaceViews.ts`, `WorkspaceHome.tsx`, `people/sectionsAll.ts` | overlaps the running group-space work | yes |
| 4 | Show learners' remarks: open count on each base and world, leading to the list | author of courses: today a "this is wrong" can stay unseen | M | `cogita/feedback.ts`, base lists, `orbis/ui` | counts only for opened (sealed) bases; a bell entry would need the service | yes (in the app) |
| 5 | Say who waits for a key ("3 people wait to be let in"), with the reason it failed | candidate and leader: the invisible wait | M | `notify/notify.ts`, `workspace/alerts.ts` | must not turn a silent success into noise | yes |
| 6 | Import page in the account menu; for `go` formats open the field itself | whoever brings JSON from an assistant | M | `importPage/places.ts`, `Elsewhere.tsx`, views, `shell/WorkspaceFrame.tsx` | many views to touch | yes |
| 7 | Alerts and chat topics open the exact thing: record → calendar and date, topic → that date, learning → that base | office, members | S | `workspace/alerts.ts:175,202`, `chat/TopicBar.tsx:231,236` | none worth naming | yes |
| 8 | "Group" everywhere in the interface instead of area / Bereich / obszar | every new person | M | `locales/{en,de,pl}/*.json` | grammar; "area" stays in code and formats | yes |
| 9 | One word per thing for form entries, and another for content reports | office: "zgłoszenie" means two things | S | `locales/*/forms*.json`, `reports.json`, `workspace.json` | owner may prefer other words | yes |
| 10 | Archived calendars and tasks can be listed and restored; until then the task button says "Archive" | anybody who pressed "Delete" | S words, M restore | `calendar/*`, `backend/Api/Calendar/Tasks.cs:331` | restore needs the service | words and calendar list: yes; API: ask to deploy |
| 11 | A page can be taken offline for good or deleted | administrator: mistakes stay for ever | M | `backend/Api/Pages/Slug.cs`, editor | loses content, breaks addresses | **ask** |
| 12 | Communities and Roles as visible tabs or choices of Groups, not footer links | administrator | S | `areas/Areas.tsx:258-259` | none | yes |
| 13 | Rare entries out of the way (lamps, modules, addresses, transfer); account menu and Account page list the same things | everybody, phone most | S | `shell/WorkspaceFrame.tsx`, `PhoneBar.tsx`, `account/Account.tsx` | habit; addresses keep working | yes |
| 14 | One share dialog with one rule for lifetime and reuse | leader: knows what was sent; safety of minors | M | `links/Share.tsx`, `AccessLinks.tsx`, `people/GroupRoles.tsx`, starters | changes what a link grants by default | **ask** |
| 15 | Person window: bookings and, later, intentions | office: all about one person | M | `people/*Section.tsx`, `bookings/` | matching by name can show the wrong person; personal data in a new place | **ask** |
