# REcreatio: inventory of views, dialogs and addresses

State: commit `81e342fc0`. Stage 1 of `RECREATIO-ORDER.md` (sections 2 and 8).

**Method and limits.** Read from the code and the locale files only. Nothing was run, so nothing here was seen on a screen, and step counts are clicks counted from the code. Page modules (the module kinds) are inventoried elsewhere. The inner views of the five parts of Cogita are decided in `documentation/orbis/` and are listed briefly. Paths are relative to `frontend/src/app/` unless they start with `frontend/`, `backend/`, `documentation/` or `locales/` (= `frontend/src/locales/`).

**Who.** V visitor (no account) · Pu pupil · L parent or candidate with a link · G group leader · A administrator (parish with everything on) · Op operator of the platform.

**Get there.** M menu (`shell/WorkspaceFrame.tsx`) · M? menu entry shown only under a condition · AM account menu · S search (Ctrl K) · B button or link in another view · N notification · LO link or QR only.

## 1. Views and subpages

### 1.1 Workspace frame

| Thing | What it is |
|---|---|
| Sidebar (computer) | Five blocks: Now, Calendar, Chats (+ SMS, Lamps, Matters) · People, Groups (+ Contacts) · parish block · Cogita · collapsed "Settings / Ustawienia" (Modules, Addresses), then the account menu |
| Parish block | Masses, Bookings, Registry, Forms, Pages. Each only if the account has one (`shell/navHas.ts`). Heading "Parish / Parafia", "Office / Kancelaria" or "a and b" |
| Phone bar | The first four of the daily entries plus "More / Więcej" (`shell/PhoneBar.tsx`) |
| Who "leads no page" | No Modules, Addresses, Bibliotheca, Scriptorium, Cantorium (`WorkspaceFrame.tsx`, `basic`) |
| Learner shell | Accounts made through a class QR see only learning and four account pages (`shell/LearnerShell.tsx`, `cogita/classes/classModel.ts`) |
| Alone shell | No network or no account: SMS (phone edition) and offline learning (`shell/AloneShell.tsx`) |

### 1.2 Today

| Address `#/workspace…` | Menu EN / PL | For | Who | Get there | Shares with |
|---|---|---|---|---|---|
| (none) | Now / Teraz | Waiting for you, unread chats, due learning, today's appointments, tasks, pages; "New" menu. "Your pages" first for who leads none | Pu G A | M | Parts of `workspace/ViewParts.tsx` with the group overview |
| `/widok`, `/widok/area:<id>` | View / Widok | Old address; redirects home or to the group | (old links) | LO | — |
| `/calendar`, `/calendar/<date>`, `/calendar/zaplanuj/<calendar>` | Calendar / Kalendarz | Own appointments of every group; day, week, month, list; apply a plan | Pu L G A | M, N | Masses and bookings appear in it (`calendar/calendarBookings.ts`); events also on pages and in groups |
| `/tasks` | Tasks / Zadania (tab under Calendar) | Now, overdue, today, soon, repeating | Pu G A | tab, Now page, N, S | Calendar data; bell |
| `/chat`, `/chat/nowa`, `/chat/<id>` | Chats / Rozmowy | Conversations of groups, channels, pairs, form seats | Pu L G A | M, N, S | Same keys and members as the group (`chat/ChatPage.tsx` header); page chat modules |
| `/sms`, `/sms/<thread>`, `/sms/nowa`, `/sms/archiwum`, `/sms/pliki`, `/sms/numery`, `/sms/wysylka` | SMS / SMS | Phone's SMS app; archive; files by link; own numbers; bulk sending | A G | M? (phone edition, or after an archive) | Contacts; bulk SMS of forms |
| `/lamps`, `/lamps/nowe`, `/lamps/pilot`, `/lamps/<id>`, `/lamps/timer/<id>` | Lamps / Lampy | Bluetooth lamps, timers, learning a remote | A | M? (as SMS) | none |
| `/sprawy`, `/sprawy/<report>` | Matters / Sprawy | Reports (operator), event catalogue, listing requests, own blocked content, data controller items | Op A G | M? (only when something waits), N, S | Data controller settings of a group |

### 1.3 People and groups

| Address | Menu EN / PL | For | Who | Get there | Shares with |
|---|---|---|---|---|---|
| `/people`, `/people/<entry>` | People / Osoby | One list of the people of this account; groups above it | G A | M, S | Person window; link to Registry at the bottom |
| `/people/group/<key>[/<person>]` | (group page) | Everybody of one group: progress, missing items, chosen date, unread; a group = form folder, form, or area (`people/peopleGroups.ts`) | G A | B from People | Form entries, steps, chats |
| `/people/person/<entries>` | (person page) | Everything about one person, editable | G A | B from person window or group page | Office panel of forms |
| `/contacts`, `/contacts/nowy`, `/contacts/<id>` | Contacts / Kontakty | Own sealed address book, synced to the phone | A G | M? (as SMS), B from SMS | SMS |
| `/areas` | Groups / Grupy | List of groups (areas) | Pu G A | M, S | Person and group windows |
| `/areas/new` | | Create an empty group | G A | B, "New" menu | — |
| `/areas/<id>` + `/profil`, `/osoby`, `/dostep`, `/ustawienia` | tabs: Kind / Rodzaj, Overview / Przegląd, People / Osoby, Access / Dostęp, Settings / Ustawienia | One group: its kind, overview, members and levels, links and public access, data controller, chat, keys, delete | Pu G A | B from list, S, N | Overview parts = Now page; AI access; share links |
| `/wspolnoty`, `/wspolnoty/nowa`, `/wspolnoty/<root>/{struktura,jednostka,osoby,obsada,json,historia}[/<unit>]` | Communities / Wspólnoty | A tree of groups with positions and persons, guided setup | A | link at the foot of Groups (`areas/Areas.tsx:258`), S | Each unit is a group |
| `/roles` | Roles / Role | Graph of keys: create, name, pass on, revoke | A | link "Roles (technical)" at the foot of Groups (`areas/Areas.tsx:259`), S | Same memberships as group tabs |
| `/registry`, `/registry/<area>` (tabs Addresses, Pastoral visit, Import and JSON) | Registry and house visits / Kartoteka i kolęda | Addresses, households, yearly visit | A | M?, B at the foot of People, S | Own data; households are not the People list |

### 1.4 Parish and office

| Address | Menu EN / PL | For | Who | Get there | Shares with |
|---|---|---|---|---|---|
| `/masses`, `/masses/<calendar>/<day>/<mass>` | Masses and services / Msze i nabożeństwa | Plan services, type intentions, print | A | M? (a liturgical calendar exists), S, B from calendar records | Calendar items |
| `/bookings`, `/bookings/new`, `/bookings/<id>` | menu "Bookings"; page title "Reservations" / Rezerwacje | Things one can reserve, rules, who holds what | A | M? (a resource exists), B from Mass terms, N, S | Calendar; booking module on pages |
| `/forms`, `/forms/<id>` (tabs: questions, people, entries, steps, layout, logic, settings), `/forms/new`, `/forms/mapa-formularzy[/<id>]` | Forms / Formularze | Forms, their entries, sub-forms, form groups, map | G A | M?, "New" menu, N, S | A form is a page module; entries feed People |
| `/pages`, `/pages/<path>`, `/pages/~`, `/pages/<path>/<module>` | Pages / Strony | List or tree of own pages, page editor, claim an address | G A | M?, Now page, group tabs, S | Modules; forms open under a page too |
| `/modules`, `/modules/<kind>[/<id>/new]`, `/modules/mapa` | Modules / Moduły | All modules of every kind, unused ones, dependency map | A | M (under Settings), S | Forms (`/modules/form/…` redirects to `/forms`) |
| `/addresses` | Addresses and domains / Adresy i domeny | Aliases and own domains of pages | A | M (under Settings), S | Pages |

### 1.5 Cogita (five parts, decided)

| Address (old and new form) | Menu | Who | Get there |
|---|---|---|---|
| `/library` = `/cogita/bibliotheca` | Bibliotheca | G A | M, S |
| `/knowledge` = `/cogita/lexicon` | Lexicon | Pu G A | M, S |
| `/learn` = `/cogita/lexicon/earlier`; `/learn/bez-sieci` | Earlier worlds / Wcześniejsze światy (also "Learning / Nauka") | Pu G | M, Now page, N |
| `/orbis` = `/cogita/orbis` | Orbis (behind a per-device switch) | Pu G | M? |
| `/scriptorium` = `/cogita/scriptorium` | Scriptorium | A G | M, S |
| `/cantorium` = `/cogita/cantorium` | Cantorium | A G | M, S |
| `/klasa/<class>/<base>` | Class / Klasa | Pu | LO (QR); also a dead S entry (section 3) |

### 1.6 Account

| Address | EN / PL | For | Get there |
|---|---|---|---|
| `/account` | Account and password / Konto i hasło | Person card, persons as JSON, own seats, delete account; rows to the pages below | AM, phone More |
| `/account/widok` (= `powiadomienia`) | Notifications / Powiadomienia | Order of "waiting" items (with JSON), this device's notifications, amount of motion | AM, phone More, bell, Now page |
| `/account/jezyk` | Language / Język | Interface language | AM, Account, S |
| `/account/wyglad` | Appearance / Wygląd | Look on this device | AM, Account, S |
| `/account/bezpieczenstwo` | Security and keys / Bezpieczeństwo i klucze | Where the key is kept, devices | AM, Account, S |
| `/account/urzadzenie` | Storage on this device / Pamięć na tym urządzeniu | Kept copies, offline; **the Orbis switch** | Account, S, learner menu (not in AM) |
| `/account/przeniesienie` | Data transfer / Przeniesienie danych | Remaining migration of old data forms | AM, Account, S |
| `/account/dostep-ai` | AI access / Dostęp dla AI | Assistant connections and their groups | AM, S, hint at a group's AI card (no row on Account) |

### 1.7 Outside the workspace

| Address `#/…` | For | Who | Get there |
|---|---|---|---|
| (empty), `<page path>`, own domain | Public page | all | site menu, links |
| `<page>/portal/<token>/<key>`, `seat/<token>/<key>` | A personal place without account | L | LO |
| `dolacz/<secret>` | Accept or use an access link | L | LO; "add to account" bar |
| `<aim>?dostep=T` | Link that opens one thing | L | LO |
| `moje` | "My communities" for a personal link | L | LO |
| `verify/<token>` | Confirm a phone number | L | LO (SMS) |
| `plik/<secret>` | File or album by link | L V | LO; SMS → Files |
| `widget/<module>/<page>` | A module inside a foreign site | V | embed code from page builder |
| `zawody` | Take part in a contest | Pu | QR or typed code |
| `razem` | Follow a liturgy text together | V | QR or code |
| `piesn/<collection>/<recording>` | Song page with voices | V | share link |
| `zglos`, `zglos/<kind>/<id>`, `zglos/stan` | Report content; state of a report | V | page footer, module, widget, clause |
| `telemetria` | Anonymous map loading numbers | anyone | none (section 4) |
| `polacz-ai/<id>`, `ai-plik/<token>` | Connect an assistant; hand it a file | A | redirect from the assistant |
| workspace `calendar` without account | Calendar of a link holder | L | the link's target |
| sign-in form | Sign in / create account | V | every workspace address without account |

## 2. Dialogs, panels and "more" menus

| Dialog or panel | Where | Does |
|---|---|---|
| Search (Ctrl K) | everywhere | Views, groups, modules, pages, chats, people, appointments, Cogita entries |
| Bell panel + toasts | top bar | Same items as "Waiting for you"; mark seen; to Notifications |
| Phone "More" | phone | Rest of the menu, Account, Notifications, update, sign out |
| Account menu | sidebar foot | Account, Notifications, Language, Appearance, Security, Transfer, AI access, "Only learning", update, sign out |
| Person window / group window | from any name; group button on Groups list and group page | Person or group from every part; group window has its own settings "Access and keys" |
| "New" menu + starter dialogs | Now page | New event, group, school, learning course; empty form; empty group |
| "New group" (blueprints), "Save as blueprint" | Groups list, group window | Second group builder |
| Communities wizard, run/plan | Communities | Third builder |
| Share | pages, groups, calendar, forms | Address or access link, QR |
| Delete group; delete account | group Settings; Account | Preview, then delete |
| Event editor, event details, calendar settings, "Calendars", plan apply, scheme and plan editors, records | Calendar | Settings and JSON of a calendar sit inside these |
| Task dialog, task day | Tasks | |
| Reservation dialogs, "to confirm" | Bookings, calendar | |
| Mass cancel, print sheet, More → JSON | Masses | |
| Chat settings, preferences, scheduled, policy, forward, media shelf, history, delete, topics, JSON, my code | Chat | About a dozen dialogs |
| Bulk SMS, form list "…" menus, sign sheet, list JSON | Forms | |
| Registry: add many, house | Registry | |
| SMS: mute, block, send later, compose sheet, blocked numbers; thread menus | SMS | |
| Report content | chat message | |
| JSON panel ("import and export") | persons, group, calendar, masses, tasks, chat, communities, roles, registry, contacts, bookings, lamps, page, module, addresses, notifications, form lists | About 17 separate import places outside Cogita (`<JsonPanel>`) |

## 3. What is no longer there, points wrong, or works half way

| # | Finding | Proof |
|---|---|---|
| 3.1 | Search offers the view "Class". It opens "This address leads to no class — scan again" | `shell/SearchPalette.tsx:60` filters only `widok`, phone views, Orbis; `cogita/classes/ClassPage.tsx:59-66` |
| 3.2 | On a phone "AI access" has no menu entry and no row on Account; only search or a group's AI card lead there. "Only learning" exists only on computer | `shell/PhoneBar.tsx` (items in More); `account/Account.tsx` AccountPage rows: security, language, appearance, storage, transfer; `shell/WorkspaceFrame.tsx:238` |
| 3.3 | "Storage on this device" (offline copies, Orbis switch) is missing from the account menu and phone More | `shell/WorkspaceFrame.tsx:232-242`; row only in `account/Account.tsx` |
| 3.4 | Notification "N people joined by link" opens the plain Groups list; it says neither who nor where. Same in the browser, the app and the bell | `notify/notify.ts:487`, `notify/notifyRich.ts:404`, `workspace/alerts.ts:197` |
| 3.5 | "Entries waiting on an appointment" opens the calendar without the calendar or appointment, although the id is in the item | `workspace/alerts.ts:175` |
| 3.6 | Bookings to confirm, late steps, duties, waiting records and ending plans appear only inside the open app (bell, Now). No push, no system notification, no setting | `backend/Api/Notifications/Push.cs:55-64` (only chat, form, link, phone); `notify/NotifyBell.tsx` settings: chats, forms, links, reminders |
| 3.7 | "Matters" can focus one report by id, but nothing passes an id | `reports/Sprawy.tsx:68,91`; `workspace/alerts.ts:251` links to `sprawy` without id |
| 3.8 | "Recently edited" is written for pages, groups and bookings and never read; the comment says the pages list shows it above the tree | `workspace/Workspace.tsx` (`useTouched('pages')`, comment above it), `areas/Areas.tsx:105`, `bookings/Reservations.tsx:71`; `useRecent` is called only for `calendar.*`, `masses.calendar`, `modules` |
| 3.9 | Guide names "Areas → area → Settings"; the menu says Groups / Grupy | `locales/en/communities.json:662`, `locales/pl/communities.json:674` |
| 3.10 | Guides name "Roles → Account → New person"; Roles is no menu entry (small link at the foot of Groups) | `locales/en/roles.json:76,179`, `locales/pl/roles.json:76,181` |
| 3.11 | Texts say "Learning → …" and "in Knowledge"; the menu says "Earlier worlds" and "Lexicon". Both names are in use | `locales/en/cogitaLearnRun.json:7`, `locales/en/libraryData.json:17`; `locales/en/app.json` (`learn`, `learnEarlier`) |
| 3.12 | The interface says "area / obszar" in many places (AI access, deletion, data controller, imports) while the menu and group list say "Groups / Grupy". One thing, two words | `locales/pl/aiAccess.json:132,135`, `locales/pl/areasDelete.json`, `locales/pl/areas.json` |
| 3.13 | Menu "Bookings" but page title "Reservations" (EN) | `locales/en/app.json` `view.bookings`; `locales/en/bookings.json` `view.title` |
| 3.14 | Two different dialogs are both called "New group / Nowa grupa" (starter and blueprint), plus "Empty group" | `workspace/Starters.tsx`, `groups/NewGroup.tsx`; `locales/*/workspace.json`, `groups.json` |
| 3.15 | The area import accepts page paths `zawody`, `razem`, `piesn`, `telemetria`, which the service reserves and will refuse | `areas/areaJson.ts:113` vs `backend/Api/Pages/Slug.Claim.cs:68` |
| 3.16 | Learning due in Orbis does not reach bell or notifications (only old learning writes the due table). Orbis is unfinished | no `learn/due` call in `orbis/store/`; `backend/Api/Notifications/Notify.cs:650` |
| 3.17 | Leftover word "Studium" with no visible use | `locales/*/shell.json:24`; `shell/StudiumItems.tsx` prints "Cogita" |

**Checked and fine:** notification targets chat, form entries (`forms/<id>/osoby`), tasks, bookings, plan apply, group settings, learning; the app's Android targets (`#/workspace/chat`, `/tasks`, `/sms…`); the addresses the assistant interface gives out (Bibliotheca, Liturgia resource, Scriptorium, Cantorium, pages, AI access); `usun-konto` page and Thunderbird add-on addresses. **Not checked:** targets inside Lexicon and Orbis, links typed into page content, texts of guides for the five parts, `templates/**` beyond a word search.

## 4. What nobody reaches

| # | Thing | State | Proof |
|---|---|---|---|
| 4.1 | `#/telemetria` | No link or text anywhere in the app | searched `app/` and `locales/`: only `routes.ts`, `App.tsx` |
| 4.2 | Communities | Only a small link at the foot of the Groups list, and search. A new account has nothing that explains it | `areas/Areas.tsx:258`; no other `viewPath('wspolnoty'` outside `communities/` |
| 4.3 | Roles | Same, labelled "(technical)" | `areas/Areas.tsx:259` |
| 4.4 | Bookings, Masses, Registry for who has none yet | Not in the menu until the first exists. Ways in: search; Bookings also from Mass terms; Registry also from the foot of People | `shell/navHas.ts`, `WorkspaceFrame.tsx:116-121`, `masses/MassTerms.tsx:177`, `people/PeopleView.tsx:104` |
| 4.5 | Dependency map | Only from the Modules start page (itself under collapsed Settings) | `modules/Modules.tsx:254` |
| 4.6 | "Matters" when nothing waits | Only search | `WorkspaceFrame.tsx` `sprawy` condition |
| 4.7 | Starter tiles component (`Starters`, default export) | Not imported; only its "New" menu is used | `workspace/Starters.tsx:66,403`; `workspace/WorkspaceHome.tsx` imports `NewMenu` |
| 4.8 | Saved "Widoki" of earlier versions | Stored, no longer read (intentional) | `workspace/workspaceViews.ts:11` |
| 4.9 | SMS, Contacts, Lamps in a browser | Hidden until the account has an SMS archive from a phone | `phone/here.ts`, `phone/archiveSettings.ts:68` |

## 5. The eleven points of section 8

### Correction to the order
| Order says | Fact |
|---|---|
| 26 views | `VIEWS` in `routes.ts` has 27 ids: 5 are Cogita parts beside Lexicon's old `learn`, and `widok` is only a redirect and `klasa` a QR target |
| Groups already one menu entry | True, but Communities and Roles are reduced to two footer links and search |
| "Modules" and "addresses" in the menu | They sit in a collapsed "Settings" block and are hidden for who leads no page |
| One calendar with layers (idea) | The calendar already shows Masses and bookings; the offices are separate editors |

### 5.1 Groups: areas, communities, roles
| View | Shows | Differs in |
|---|---|---|
| Groups | each area: members, levels, access, settings | everyday; everyone with a key |
| Communities | trees of areas with positions and persons; guided create and staffing | administrator of large structures; stores its own document and history |
| Roles | the key graph itself | technical; creates persons |

Shared: areas, roles, certificates, person window. Steps: menu → Groups → footer link (2). Friction: at least five ways to make a group (starter, blueprint "New group", empty group, Communities wizard, form virtual areas); a group also has the "group window" (own settings) and a People group page: **three pages for one group**.

### 5.2 People: people, contacts, registry
| View | Data | Rights and purpose |
|---|---|---|
| People | derived from form entries, links, accounts, area members, own notes | who the leader deals with |
| Contacts | own sealed address book in the personal area | private; phone sync |
| Registry | addresses (open) and households (sealed per area) | parish office; visit per year |
| Also | group tab "People", form people and entries tabs, Communities "People", chat members, SMS numbers, account persons | |

Shared: person window (with contact section pointing into Registry, `people/contactSection.tsx:64`). Steps People → Registry: 1 (footer link). No link from Registry to People or from Contacts to People (not found in those views; person window not checked for contacts).

### 5.3 Time: calendar, tasks, masses, bookings
| View | Data | Difference |
|---|---|---|
| Calendar | calendar items of all held groups | everyone |
| Tasks | tasks with time windows, own clock | tick off; who did it |
| Masses | the same items with kind liturgy + intentions | needs certificate on the area; typing and printing |
| Bookings | resources, rules, claims | approval; visitors book on public pages |

Calendar ↔ Tasks: one tab (same frame). Calendar → Masses/Bookings: through an item's details or the menu. Also: task and appointment reminders, form steps with calendar dates, group overview "Upcoming", page calendar modules, link calendar.

### 5.4 Messages: chat and SMS
| | Chats | SMS |
|---|---|---|
| Where | every device | phone edition; elsewhere the archive |
| Privacy | sealed by group keys | plain phone network; archive sealed |
| Partner | role, group, seat | phone number (name from Contacts) |
Shared: chat look (`ch-` classes), links to sheet "write SMS". Separate lists, search and notifications. Seat chats also appear on the person's page and on the page module.

### 5.5 Building pages: pages, forms, modules, addresses
| View | What one does |
|---|---|
| Pages | claim an address, edit the page and its modules (three modes: page, slides, presentation) |
| Forms | questions, entries, steps; also reachable as a module under its page (`/pages/<p>/<id>`) and from People |
| Modules | the same modules listed by kind, without a page; unused ones; delete |
| Addresses | aliases and domains |
A form has at least three homes (Forms, page subpage, person/group page). `/modules/form/…` redirects to `/forms`. Steps Pages → module settings: 2.

### 5.6 Things that wait
| Place | Contains |
|---|---|
| Bell | eleven kinds, order set by the account (`workspace/alerts.ts`) without today's appointments |
| Now "Waiting for you" | the same list |
| Group overview | the same, limited to the group |
| Menu numbers | chats, forms, bookings, Matters |
| Matters | reports, listing requests, blocked content, controller items |
| Controller items | listed in Matters, decided in the group's Settings |
| Tasks tab; People group page "Overdue / Unread"; form entries | their own counts |
| System notifications | only chats, forms, links, reminders, learning |

### 5.7 Rare things
| Thing | Today |
|---|---|
| Lamps | next to "Now" in the daily block (phone) |
| View settings | "Notifications" in the account menu, address `widok` |
| Transfer | top level of the account menu, although meant to disappear |
| AI access | account menu (connections) + card in each group's Access tab (links) |
| Storage, Orbis switch | a row on Account only |
| Modules, Addresses | collapsed Settings |

### 5.8 Creating visual things
| Editor | Used in |
|---|---|
| Slides and presentation editors (`pages/slides`, `pages/presentation`) | pages; a presentation can run in learning |
| Motion engine: drawings, schemes, workbench, kits (`pages/motion`) | pages, Cogita cards, boards, worksheets, lab questions (already shared) |
| Laboratories (`lab/`: physics, particles, lab2d; `lab/LabEditor.tsx`) | page modules |
| Cogita flow editor, slide drawings, graphics tab | Lexicon, earlier worlds |
| Orbis slide face | Orbis |
| Calendar flow and scheme editors, board editors | calendar, boards |
How alike their operation is: **not checked**.

### 5.9 Import and export
About 17 JSON panels outside Cogita (section 2), each in a different place: inside settings dialogs (calendar, chat), "…" menus (roles, masses, tasks, bookings, lamps), tabs (communities, registry), bottom of a page (account, addresses, notifications). Cogita has its own; Orbis has a per-world import and a common page is still planned (`documentation/orbis/STATUS.md`). One checker behind the assistant interface covers the formats (`importCheck/`).

### 5.10 Names
| Kind | Examples |
|---|---|
| Menu PL/EN | translated, but Latin part names (Bibliotheca, Lexicon, Orbis, Scriptorium, Cantorium) in every language |
| Address words English | areas, people, calendar, tasks, masses, chat, contacts, forms, pages, roles, account |
| Address words Polish | wspolnoty, widok, klasa, sprawy, dolacz, moje, zawody, razem, piesn, polacz-ai, zglos, telemetria, plik |
| Sub-steps | Polish and English mixed: `new` (areas, bookings, forms), `nowa` (chat, communities, sms), `nowy` (contacts, library), `nowe` (lamps); tabs `osoby`, `dostep`, `ustawienia` |
| Same thing, different words | area / group; Widok = Notifications; learn = Earlier worlds = Learning; knowledge = Lexicon; Bookings = Reservations; Matters |

### 5.11 Start page
| Who | Sees first today |
|---|---|
| Visitor | the public root page; workspace addresses show the sign-in form |
| Pupil from a class QR | learner home (learning only) |
| Pupil or candidate with account, leading no page | Now page with "Your pages" first; menu without building tools |
| Candidate with link | the thing the link opens, or `moje`; no start page of their own |
| Group leader | Now page (same as administrator) |
| Parish administrator | Now page with "New" menu; parish block in the menu |

A leader has no start view of their group: menu → Groups → the group (2 clicks), or People → group (2 clicks), two different pages.

### Further doubled or unclear places
| Friction |
|---|
| Three "people" surfaces for one group: group tab People, People group page, form people tab |
| Access to a group is given in: group Access tab, share dialog, starter links, class QR, form seats, Communities links, AI access |
| Notification preferences: account page, chat preferences dialog, phone settings of the app |
| Dashboard parts (`ViewParts`) repeat Calendar, Tasks, Chats, Forms, Pages lists on Now and on each group overview |
| "Settings" means: sidebar block (modules, addresses), group tab, group window settings, form settings tab, calendar settings |
| The account menu and Account page list different sets of the same subpages (3.2, 3.3) |
