# How a group gets its access today

Read from the code at commit `81e342fc0`, 2026-12-29. Nothing was started, clicked or measured: steps are **counted from the code**.
Paths: `F/` = `frontend/src/app/`, `B/` = `backend/Api/`. "Area" is what the code calls the container; to a person it is the group.

**In one paragraph.** A group *is* an area. What somebody may do is a signed certificate (`read`, `write`, `admin`, `certify`) of one of
their roles for exactly this area, and the area's epoch key in the hands of that role. Nothing is inherited from the area above or below
(`B/Areas/Area.cs:107-143`, `B/Areas/Area.Members.cs:375-385`). Everything sealed in the area opens with the one area key: inside an
area there are no finer reading rights, except a date with a narrower audience and a conversation of its own. The rights are therefore
simple enough for one entrance. What is missing is the entrance, one loader for all kinds of callers, and a way to ask.

---

## 1. The ways in

| Way in | Carried by | Reads | Does | Taken away by |
|---|---|---|---|---|
| **Visitor** | nothing | public pages, areas whose key is disclosed (`B/Areas/Area.cs:88`), card, open forms (`B/Areas/Profiles.cs:677-736`) | sends a public form | making it non-public (what was read stays read) |
| **Access link, no account** | token T in the address; proof, lookup and seal key derived from it (`F/links/linkAccess.ts:112`); the link *is a role* holding the chosen roles | all that the held roles read | with `write`: enters and changes dates; writes in the conversation after introducing itself | revoke, expiry, use count (`B/Roles/HeldLinks.cs:47-67`, `B/Roles/Roles.Invites.cs:651`) |
| **Seat, no account** | seat token and seat key (`#/seat/…`, `<page>/portal/…`); the seat *holds* roles, it is none (`B/Forms/Form.Members.cs:25-30`) | own submissions; areas of its form's roles (view `access_role_area`); granted areas (`access_grant`) | corrects answers, ticks steps, writes in its conversations, learns | seat revoked (`B/Forms/Seat.Revise.cs:464`); submission withdrawn or hidden ends the role (`B/Forms/Form.Members.cs:111-115`) |
| **Member with account** | session + key ring; person role → `holds` → group role → certificate | the area, by level | `read` reads; `write` also dates, tasks, content; `admin` also people, settings | drop role or person (`B/Areas/Area.cs:72`, `Area.Settings.cs:278`); certificates end after 2 years |
| **Pupil in a class** | one of the three above, through the class code | class area and the base's area | learns; answers go to the class area | as above |

Facts behind the table:

- **Two callers in one type.** `Callers.OfAsync` gives an account *or* the links of the browser (header `X-Recreatio-Links`), and with a
  session **only the account counts** (`B/Infrastructure/Caller.cs:47-75`). Unions exist only for one calendar
  (`B/Calendar/Calendar.Read.cs:19-28`), a page (`B/Pages/Page.Show.cs:142-263`) and a module's audience (`Page.Audience.cs:40`).
- **A seat is a third caller** with its own endpoints `/seat/{token}/…`.
- **A bound seat does not make the account a member.** Binding writes `access_holder` (`B/Forms/Seat.Open.cs:422-498`); `MayAsync` asks only
  for certificates of the account's roles. Who signed up by form and then bound the seat still has no such area in the workspace.
- **A link in a browser with a session is silent** until added to the account; the bar offers this (`F/links/HeldLinkBar.tsx:63-121`).
- **A blueprint link is shared and anonymous.** One link per position. Whoever added it to an account can be removed singly; whoever only keeps it in a browser cannot, only the whole link.
- **No key is ever renewed on leaving.** Who leaves keeps what the device already opened; the service stops giving out new things.
- **The link role's level** comes from the position: lead = admin, cooperate and member = write, accompany and participant = read
  (`F/communities/community.ts:36-38`). So a weekly group's "member" may create and change dates.

---

## 2. "Everything of this group that this person may see"

**There is no such question today, neither in the service nor in the app.** Every module loads everything the caller may see; the browser
filters by area. The nearest thing is the registry behind the group window: `registerGroupThings` / `thingsOf(areaId)`
(`F/people/things.ts:19-42`) with four modules: chat, calendar, forms, Cogita. All its loaders use the **account** ring:
`ringNow()` is `null` without a session (`F/people/sheetData.ts:19-25`).

✓ exists · (✓) exists in the service, but no screen puts it together · ✗ no way

| Thing | Account | Link without account | Seat |
|---|---|---|---|
| Dates | ✓ agenda, filtered (`F/calendar/groupThings.ts:18-52`) | ✓ agenda and calendars (`B/Calendar/Agenda.cs:168`); screen `F/calendar/LinkCalendar.tsx`, all areas mixed | (✓) one calendar at a time by `?seat=` (`Calendar.Read.cs:46-57`); **no agenda** |
| Tasks | ✓ `/workspace/tasks` (`B/Calendar/Tasks.List.cs:113-140`); **not among the group things** | **✗** account only (`Tasks.List.cs:115`) | own steps and tasks (`F/pages/parts/seat.tsx:404,516`), not the group's |
| Conversation | ✓ `/workspace/chats` (`B/Chat/Chat.cs:62`) | ✓ `/links/chats` (`B/Chat/Chat.LinkPerson.cs:41-46`) | ✓ `/seat/{token}/chats` (`Chat.cs:90-94`) |
| Announcements | ✓ a conversation of kind `channel` | ✓ read | ✓ read |
| Files | **✗ no store of a group.** Files hang on a library, a page or a message | ✗ / library files | ✗ / library files |
| Forms, submissions | ✓ `/workspace/modules` (`B/Pages/Module.cs:39`) | ✗ list; the form on its page works | ✓ own ones in `/seat/{token}` |
| Learning: bases | ✓ `/workspace/libraries`, filtered (`F/cogita/groupThings.ts:15-29`) | ✓ same list (`B/Library/Library.cs:145-187`) | (✓) one base whose id is known (`Library.Cogita.cs:105-116`); **no list** |
| Learning: sessions | ✓ `/workspace/cogita/sessions` (`B/Cogita/Cogita.Session.cs:69`) | ✗ list; one session by id | ✓ `/seat/{token}/cogita/sessions` (`:74`) |
| Orbis layers | (✓) in the same library list, but group things know no kind `orbis` and send it to the library (`F/cogita/groupThings.ts:25`) | (✓) the store opens it (`F/orbis/store/access.ts:111-134`); **the pages ask for an account** (`F/orbis/ui/OrbisHome.tsx:60-78`) | (✓) same |
| Texts | ✓ a library of kind writing | ✓ readable, no screen without account | (✓) by id |
| People, leaders | ✓ members and group window | ✓ `/workspace/area/{id}/members` (`Area.Members.cs:154-168`), no screen | ✗ |
| Pages of the group | **✗** nothing lists pages by area for a participant; the owner's desk knows `accessAreaIds` | ✗ | ✗ |

By person:

- **Participant with a link.** `#/moje` lists the groups: name, role words, count of new messages, buttons (`F/communities/MyUnits.tsx`).
  For a group from a blueprint it shows no role words: line 67 skips documents of kind `group`. "Calendar" opens the calendar of all groups.
  The "Group" button **does nothing**: its window hangs in the workspace frame only (`F/shell/WorkspaceFrame.tsx:298`), and `#/moje` stands in
  `PlainFrame` (`F/App.tsx:365-367`).
- **Participant with an account.** The full workspace, or the learning-only shell, which has the views learn, class and account
  (`F/cogita/classes/classModel.ts:172-176`): no dates, no conversation. `#/moje` tells them they hold no link (`MyUnits.tsx:95`).
- **Parent.** Only the `class` blueprint has the position (read). There a parent sees exactly what a pupil sees. A parent who signed up a
  child holds the *child's* seat. "Parent of this child" is known nowhere as a relation.
- **Animator.** `cooperate` = write: dates, tasks, content; not people, settings or links. Seeing submissions depends on the form's answer areas.
- **Administrator.** Everything, spread over Groups, group window, area page, forms, pages, calendar, Cogita.

**The pattern that solves "all callers" already exists:** `F/orbis/store/access.ts:4-9,111-134` tries the ways in order: member, visitor, link,
seat. `F/cogita/classes/ClassPage.tsx:140-181` already shows one address with four faces (lead, member, person with a seat, stranger).

---

## 3. Asking for access

**A signed-in person who does not belong cannot ask today.** The class page says only that there is no code (`ClassPage.tsx:170-180`). There is
no stored state "asked, not yet decided". Four neighbours of it:

**a) Link.** No question, no approval: whoever has it, is in.
Person, 3 steps: open, choose the person, "Join" (`F/links/JoinLink.tsx:35`). Leader, 2 steps: copy the link, send it.

**b) Sign-up form that feeds a role.** Looks like approval and is none: **the role is given at the moment of sending**
(`B/Forms/Form.Submit.cs:496-502`). The "confirmed by a leader" setting of the blueprint (`intake.confirm`) only writes a sentence on the
page (`F/communities/communityCompile.ts:151-158`).
- Person, 5 steps: open page, choose whom it concerns, fill in, send, answer "connect with your account?" (`F/forms/FormCard.tsx:425-437`).
- Leader, 0 steps to let in. The role key follows by itself when a browser of a leader who holds the role is open
  (`F/roles/memberRole.ts:164-191`, `F/notify/notifyRich.ts:239-252`). **Until then the person belongs and reads nothing.**
- To refuse: open form, open entry, hide or revoke: 3 steps, after the fact.
- Result: a *seat* with rights, not the account (section 1).

**c) Form without a role, then by hand.** This is the only real approval. Person 4 steps + leader about 5 (bell, read, create link with role, copy,
send outside the app) + person 3 (open, choose, join) = **about 12 on both sides and one message outside the app**. Letting in *one* seat
is impossible: `/members/enroll` takes all (`B/Forms/Form.Members.cs:397-438`).

**d) Contact code.** Person 2 steps (copy code, send it outside), leader about 6 (area, add role, "code", paste, name, level and add;
`F/areas/AddRole.tsx:92-105`). Gives the person a certificate directly in the area, not the group's role, so "who learns" is not set.

**What a request could be built on, without a migration:**

- The service already tells a stranger which forms of an area take sign-ups: `GET /area/{id}/profile` → `forms`, `name`, `main`
  (`Profiles.cs:711-735`). Conditions: the area has a profile, somebody is responsible for the data, the form is on a public page
  (`Profiles.cs:640-660`). The name is given only if the card is readable or the main page is public (`:713-714`).
- `app.registration.role_id` can name the **account's person** (`Form.Submit.cs:232-258`); the wire field exists (`F/forms/submissions.ts:221`),
  the form card does not send it.
- With that id a leader's browser can already let the person in: public key from `/workspace/role/{id}/card`
  (`B/Chat/Chat.Names.cs:141-165`), then `joinArea` (`F/areas/area.ts:448`) → `/workspace/area/{id}/grant`, which needs `certify` or `admin`
  (`Area.Members.cs:356-361`). **So "ask" = a small form without a role, and "approve" = grant to the person who asked: 2 + 2 steps,
  no new right.**
- For a seat without account, `app.access_role.module_id` may be NULL: "given by hand" (`B/Sql/0091_role_access.sql:58-63`, view `:85-90`).
  Only the endpoint is missing (service code, no migration). The seat key is opened by the leader as today (`memberRole.ts:132-156`).
- "Declined" has no field; hiding the entry (`B/Forms/Form.cs:127`) is the nearest.

---

## 4. Several groups of one person

| Where | For whom | Shows | Change group |
|---|---|---|---|
| `#/moje` | links only | all groups of all links in this browser (up to 20 links) | open the group's page if it has one |
| Groups / area list | account | all areas as a tree, helper areas among them (`F/areas/Areas.tsx`) | click |
| Learner home | account | classes, homework, due reviews | click; only the first base has an address (`F/cogita/classes/LearnerHome.tsx:75`) |
| Person picker on a page | seats, links, account persons | *who am I here*, not *which group* | choose |
| Menu of a public page | everybody | pages of the site | — |

There is no switch "group A / group B" that keeps the place (dates → dates). Link, account and seat memberships of the same person are never in one
list. The answer to "which groups are mine" is there for account and link in the same endpoint, with my level, parent, public level and whether
it belongs to a conversation or a form (`/workspace/areas`, `Area.Members.cs:22-143`).

---

## 5. Blueprints

| Blueprint | Positions (level) | Things |
|---|---|---|
| `choir` | conductors (admin), helpers (write), singers (write) | conversation, channel, calendar |
| `class` | teachers (admin), students (read, learns), parents (read) | conversation, calendar; kind `class` |
| `confirmation-year` | catechists (admin), animators (write), candidates (read, learns) | conversation, channel, calendar, form "sign-up" → candidates; **no parents** |
| `weekly-group` | leaders (admin), members (write) | conversation, calendar |

Files: `F/groups/blueprints/*.json`. What happens:

1. Everything that carries rights goes out in **one** request `POST /workspace/groups`: area, kind, roles, certificates, names, links (365 days),
   calendar, conversations, sealed document (`F/groups/groupCreate.ts:144-202`, `B/Areas/Groups.cs:35`). All or nothing.
2. Then what carries none: import keys, the **empty** form, an empty base (`groupCreate.ts:244-296`). What fails is remembered as missing and
   can be completed later.
3. Conversation and channel wait until somebody is responsible for the data (`groupCreate.ts:208-213`).

**No page and no entrance comes with it.** The links have no destination (`aim: null`, `groupCreate.ts:172`) and end on the joining page. The
sign-up form is empty and stands on no page, so nobody can reach it.

**Where an entrance fits in:**

- `aim` in line 172. The area id is known there. An existing link gets it afterwards by `setLinkAim` (`F/links/linkAccess.ts:167`); the service takes any
  path up to 400 characters (`B/Roles/HeldLinks.cs:102-111`).
- The sealed document `StoredGroup` (`F/groups/groupPlan.ts:127-140`): position → role, position → link, who learns, thing → id. **Everybody who reads
  the area can open it, links included** (`B/Areas/Area.Setup.cs:80-114`); only admins write it; versions kept; 2 MB. A further optional field
  needs no migration, and `completeGroup` keeps unknown fields (it spreads the document). Older groups and communities have another document
  (`UnitView`) or none: **the entrance must work without the document**, from rights alone.

---

## 6. From an existing group to a working entrance today

"Working" = a candidate opens one link and finds dates, conversation, tasks and learning. By a page with modules:

| # | Step | Actions |
|---|---|---|
| 1 | Have an address above, or a code for one (`B/Pages/Slug.Claim.cs:158-170`); create a subpage under it | 3 |
| 2 | Open the editor, add calendar, choose calendar | 3 |
| 3 | Add conversation, choose it | 2 |
| 4 | Add learning, choose the base | 2 |
| 5 | Add tasks/steps (only for seats of a form) | 2 |
| 6 | Arrange sizes for phone and computer | 2 or more |
| 7 | Bind the page to the group's area (`/workspace/slug/areas`) | 2 |
| 8 | Save | 1 |
| 9 | Per position: open links, set this page as destination, copy | 3 × positions |
| 10 | Send | 1 × positions |

**About 17 actions plus 4 per position: 29 for a confirmation year**, and it breaks when anything new is added to the group: a new calendar or
base must be put on the page by hand. If the base lies in another area, its rights are a further step (`F/cogita/classes/classes.ts:316` does it
for classes). The whole-screen page (`F/pages/PageWhole.tsx:34-50`) shows **one** module and has no subpages, so it shortens steps 2-6 to one thing.

Only for learning it is short: attach a base to the class, show the code: about 4 actions (`classes.ts`, `attachBase`).

---

## 7. One address for everybody

**Rights: nothing new is needed.** The four persons already differ by certificate: read, read, write, admin. What to show follows from facts the
service gives with the list of areas (`myLevel`, `mayCertify`) and from what each loader returns. What is needed is code in the app:

1. **One "caller here"** for an area: account ring, else link ring (`linkMe()`, `F/links/linkMe.ts:53-71`), else seat, else stranger. If the account
   does not reach the area but a link or seat of this browser does, use that and offer to connect it.
2. **Group things for every caller**: `ThingSource.load(areaId, signal)` gets the caller instead of `ringNow()`; new sources for tasks, files,
   Orbis, texts, people, pages.
3. **Small service additions, no migration:** tasks for links (`Tasks.List.cs:115` → `Callers.OfAsync`; ticking off needs a person, so reading first);
   agenda and library list for a seat; one role for one seat (section 3). Optional and later: one question "all of area X".
4. **Parent and candidate see the same** as long as both only `read` the same area. Something only for parents needs its own conversation or a
   narrower date audience (`visibility_area_id`): an inner area with the parents' role. Blueprints can create it; hiding it in the app is no protection.

**Which address:**

| Form | Judgement |
|---|---|
| `#/moje/<areaId>` | **Best without risk.** The word is reserved in both lists (`F/routes.ts:128`, `Slug.Claim.cs:68`), needs no account, and `slugged: false` puts the rest into `tail` (`routes.ts:310-316`). An old app opens the old list instead of an error. `#/moje` stays the list. The Polish word is known to the public already |
| `#/grupa/<areaId>` or another new word | Possible: new word in **both** lists, API first. Old apps take it for a public page that does not exist (`routes.ts:291-307`). An existing page with this root would be hidden: check first |
| `#/workspace/<view>/<areaId>` | Needs an account today except for calendar and class (`F/App.tsx:442-489`); old apps ask a link holder to sign in. Not for participants |
| `#/<own page>` with a module | Beautiful and readable; needs an address and a page per group. Good as an *additional* door that shows the same space |
| a readable name instead of the id, e.g. `#/moje/confirmation-27` | Only through the page register (`slug`), or resolved locally among *my* groups; a stranger cannot be sent there |

The id is an unguessable-looking but **not secret** value. For a stranger the service must keep answering as for something that does not exist, unless the group
has a public card. The link's token stays the separate, secret part: `#/dolacz/<T>` with `aim`, or `?dostep=T` behind the address.

**Impossible or only half possible without a migration**

- A real state "asked / approved / declined / on the waiting list" with date and by whom. The substitute is a form entry, seen and granted or hidden.
- "Left on …" for a membership; removing one person from a shared anonymous link; who used it.
- A relation parent → child in the rights.
- A key renewal when somebody leaves, and rights that differ inside one area. Both are larger than a migration: a change of the model.
- Files of a group as a thing of their own (a library in the area can carry them without a migration).
- Reading in the browser of a new thing that the **person has no key for yet**: the key waits for a leader's open browser (section 3b). No entrance can hide
  this wait; it must say it.

**Risks for the rights**

1. *Hidden is not protected.* A candidate with `read` can open everything sealed in the area: the member list with names, the group document, every date without a
   narrower audience. The entrance must never suggest otherwise, and the "who reads this" line must stand at the place where somebody writes.
2. *Learners read the whole area of a base*, solutions and unpublished parts included (`documentation/PEOPLE-AND-GROUPS.md`, §8.1 S5).
3. *`member` writes.* A simple entrance makes this right visible to many people for the first time.
4. *Shared links* go around in messengers. For minors a personal link per person, or the request with approval, is the safer default.
5. *Lead link = admin.* It must never get the same short way of sharing as the candidates' link.
6. *Mixed identities*: a leader opens a candidate's link while signed in. The page must say as whom one is here (`ClassPage.tsx:150-161` solved it).
7. *Data of minors*: without a responsible person there is no conversation and no form; the entrance needs a calm sentence for that.
