# People, groups and access — analysis and design

Status: analysis and proposal, 2026-12-20. Nothing is built and no code was changed. Every claim is tied to
`path:line` (repo-relative). Where a document and the code disagree, the code wins and the place is marked
**DOC/CODE**. Points that need the owner's choice are marked **DECISION**. Earlier proposals (the page "Working with
many groups", same day) are checked in §8.7.

Contents: 0 In one page · 1 Constraints checked · 2 Answers to the open questions · 3 Doors · 4 Groups ·
5 People lists · 6 Tasks · 7 Chats and "its people" · 8 The mess · 9 Target as experience · 10 Target as structure
(designs A–E) · 11 Scenarios · 12 Recommendation (phases, migrations, rollback, tests, risks) · 13 Questions

---

## 0. In one page

**What is wrong.**
- **A person has no identity across doors.** It is a person role, a seat (one per form, link or device), or a
  personal link role (§3.7). The connections that do exist are hidden on purpose or half-built: `access_holder` is
  visible only to the person, and holders of a group role are hidden from its leaders (`backend/Api/Roles/Roles.cs:227-228`).
  There are more than ten name stores (§8.3).
- **Groups come in twelve shapes** (§4). Underneath they are mostly the same thing, an area. There are three
  different "classes" that share one kind and one role key.
- **The service gives nothing through nesting** (`backend/Api/Areas/Area.cs:113-140`). Levels exist only where the
  communities importer writes them out as certificates.
- **Nothing targets several groups.** All three task models and the chat are one group at a time (§6, §7).
- **No time.** Nothing ends a membership on a date, and certificate renewal even revives expired ones (§4.3).

**Fix first.** These four security and privacy defects need no design decision:
1. Any account that reads an area can open every link person's seat key. It can then act as them; in a class, a
   student can act as any guest classmate.
2. Anyone who redeemed a role link can revoke, rename or retype the role it gives. In a class, one student can
   remove "Uczniowie" for everyone.
3. With "sub-units see", the community root document can be opened by every member link, leaders-only fields
   (health, diet, parent phone) included.
4. A person release can be sealed under a public key.

Details are in §8.1.

**Recommendation: Design B, "one shape for groups, windows over everything"** (§10.3).
- Every group is an area, and so is a selection of groups ("a group made of groups").
- A person window and a group window are computed in the browser from sections that modules register.
- "Same person" is a sealed row in a leaders' area.
- Memberships get an end.
- The yearly rollover renames cohorts instead of moving people, so no link changes.

It needs two small additive migrations and no new cryptography. Key rotation and faster keys stay as an optional
Design C.

**What I need from you:** seven questions in §13.

---

## 1. Your constraints, checked against the code

| # | Constraint (as you stated it) | Verdict | Evidence |
|---|---|---|---|
| 1 | The browser holds the keys; the service stores ciphertext and never decrypts (except the AI link) | **QUALIFIED.** It holds at rest. But at registration the service generates the master key, and at every login it receives the Argon2id result (PasswordKey), which alone opens `master_key_sealed`. The comment says the opposite | `backend/Api/Identity/Auth.cs:116` (master key on the server), `:211` (PasswordKey received), **DOC/CODE** `Auth.cs:22-23` |
| 2 | Names are sealed (0097) | **CONFIRMED, with leaks.** `invitation.label` is plaintext; a community link label is position + unit name. Chat members get it as `via`. Area names are plaintext, including mini areas | `backend/Api/Chat/Chat.Messages.cs:103-105`; `backend/Api/Forms/Form.Virtual.cs:969` |
| 3 | Every seat has its own key, wrapped under the link key and under the area epoch key (`seat_key_for_area`, 0023) | **CHANGED.** The envelope depends on the origin. A self-registered seat has its key under the **intake RSA** key (`seat_key_for_intake`), not the area epoch. A link person's seat is under the area epoch key, which every reader of the area holds (defect S1). `seat_key_for_office` is never read | `backend/Api/Forms/Form.Submit.cs:375-403`; `frontend/src/app/links/linkPerson.ts:167`; `backend/Api/Forms/Seat.cs:128-137` |
| 4 | A public self-registration makes a new seat; a token submission attaches; one submission has one seat | **CONFIRMED, with gaps.** A submission has **at most** one seat: office entries and claim-only entries have none. The token path does not check that the form relates to the seat's area, so another area's office cannot name or relink such a seat | `backend/Api/Forms/Form.Submit.cs:189-209, 273-277`; `backend/Api/Forms/Form.Entries.cs:186-197` |
| 5 | Person data is `person_value`, released per area as `person_release` | **CONFIRMED, with gaps.** A release may be sealed under a **public** epoch key. The area is not in the AAD. Any non-account role, not only kind `person`, can hold values | `frontend/src/app/account/person.ts:192-204, 68-69`; `backend/Api/Identity/Person.cs:327-403, 497-513` |
| 6 | Creating a role = 2× RSA-4096 | **CONFIRMED.** Registration makes 4 pairs: the root on the server (comment: ~15 s), the first person in the browser. Every link is a role. Seats are deliberately not roles | `backend/Kernel/RoleKeys.cs:57-91`; `backend/Api/Identity/Auth.cs:134, 283`; `frontend/src/app/core/crypto.ts:562-588`; `backend/Api/Sql/0091_role_access.sql:26-27` |
| 7 | No key rotation; epochs only at area or mini-area creation | **CONFIRMED.** The reasons `member_left` and `rotation` exist only in a CHECK constraint. Two comments promise effects that do not happen | `backend/Api/Areas/Area.Create.cs:227-249`; `backend/Api/Forms/Form.Virtual.cs:957-962`; `backend/Api/Sql/0001_identity.sql:189-190`; **DOC/CODE** `backend/Api/Roles/Roles.Invites.cs:599`, `frontend/src/app/links/AccessLinks.tsx:21-23` |
| 8 | Certificates last 2 years and are renewed in a leader's browser; community links last 365 days | **CONFIRMED, plus a bug.** Renewal also renews **expired** certificates and makes the renewer the issuer. Class links also last 365 days, kind-role links 90 or 365, the default is 30. No endpoint extends a link | `backend/Api/Areas/Area.Renew.cs:42-52, 142-150, 193-203`; `frontend/src/app/communities/communityImport.ts:279`; `frontend/src/app/cogita/classes/classes.ts:180-185`; `backend/Api/Roles/Roles.Invites.cs:40-48, 81, 141` |
| 9 | Collecting data needs a data controller | **CONFIRMED, with gaps.** The rule is "nearest live controller up the chain, depth 16". Re-parenting rewrites the answer for past dates. A form's clause comes from the module's area, while answers go to each field's area | `backend/Api/Areas/Controllers.cs:84-122, 81-82`; `backend/Api/Areas/Area.Setup.cs:202-260`; `backend/Api/Forms/Form.cs:405-425` |
| 10 | The service never re-seals | **CONFIRMED.** The 0037 re-wrap happens in the office's browser | `frontend/src/app/forms/useFormOffice.tsx:529`; `backend/Api/Forms/Form.Config.cs:107-123` |
| 11 | A Cogita class = an area of kind `class` under the base's area, role "Uczniowie", an intake and a QR link, from one base | **CONFIRMED, with nuances.** The class goes under the base area **only if** the creator may admit people there; otherwise it is top level. The intake is sealed for the **creator's person**, so co-teachers cannot open progress. The kind is the same as a 0134 school class | `frontend/src/app/cogita/classes/classes.ts:136-176, 148, 166` |
| 12 | `learn_batch` belongs to a role or a seat | **CONFIRMED** | `backend/Api/Sql/0109_cogita.sql:81-103` |
| 13 | Chat messages carry `author_role_id` (0052) | **CONFIRMED, plus more.** Messages also carry `author_access_id` (0053, the seat) and `author_person_id` (0095). The person is in neither the signature nor the AAD | `backend/Api/Sql/0052_chat.sql:68`; `0053_chat_seats.sql:85-103`; `0095_chat_person.sql:21-24`; `backend/Kernel/MessageRecord.cs:22-40` |

---

## 2. Answers to the questions you could not settle

### 2.1 Can the leader of a base's area open learners' progress?

**No. Only the class creator can.**

How a batch is sealed (`frontend/src/app/cogita/learn.ts:409-425`):
- One random key K seals the batch (AAD `cogita|learn_batch|<id>`).
- `key_for_holder` is K, RSA-wrapped to the person role's wrap key (account learner) or P-256-wrapped to the
  seat's chat identity (guest) (`frontend/src/app/cogita/holders.ts:27-55`).
- `key_for_area` is K, RSA-wrapped to the **intake** public key of the target area (`holders.ts:133-173`). For 0136
  mini areas it is sealed under the epoch key instead. It is NULL for a personal area and for `run` batches.

Where the batch goes:

| Situation | Target area | Source |
|---|---|---|
| Learning on the class page | that class | `frontend/src/app/cogita/classes/ClassPage.tsx:643` |
| Learning in Nauka | the **first** class of the base, sorted by name (bug B3) | `frontend/src/app/cogita/classes/classes.ts:123-125` |
| No class | the learner's own area (no `key_for_area`) | — |
| The base has `storageAreaId` | that area | — |

Who can read it:
- The class intake is sealed for the creator's person role (`classes.ts:166`;
  `frontend/src/app/forms/intake.ts:51-58, 89-91`), so only the creator opens it.
- A co-teacher with admin on the class can list the ciphertext but not open it.
- The base area's leader cannot even list it. Rights are exact-scope (`backend/Api/Areas/Area.cs:113-140`), and the
  service reports such batches only as `hiddenAreas`/`hiddenLearners` (`backend/Api/Cogita/Cogita.cs:566-573`).
- `GET /workspace/learn/area/{id}/batches` needs only Read (`Cogita.cs:474`). Students therefore see classmates'
  holder ids, times and counts, but no content.

### 2.2 How is a seat's chat message stored, and how does the UI name it?

**Storage.**
- `author_access_id` = the seat, signed with the seat's P-256 identity (`backend/Api/Chat/Chat.Messages.cs:545-557`).
- `author_role_id` and `author_person_id` are NULL.
- The sealed body carries `name` (self-claimed) and `via` (`frontend/src/app/chat/chat.ts:384-389`).
- A link person's `via` also comes from plaintext `invitation.label` (`Chat.Messages.cs:103-105`).

**Display.**
1. `messageAuthor` (`frontend/src/app/chat/chatAuthor.ts:127-141`) takes the name from the body first, then the
   office's seat name. That order prefers the self-claimed name (`chatAuthor.ts:130`).
2. `authorText` makes "Imię Nazwisko (Rola)" (`chatAuthor.ts:143`).
3. The result is drawn as plain text, `div.ch-author`, which is **not clickable**
   (`frontend/src/app/chat/ChatLog.tsx:886-889`).

The client already holds `authorRoleId`, `authorPersonId` and `authorSeatId` for every message
(`Chat.Messages.cs:232-256`). A click can therefore open a person window without any server change.

### 2.3 What does `Audience.PeopleOf` cover?

It covers **seats only**. It is a predicate on one `app.access` row (`backend/Api/Areas/Audience.cs:104-112`) with
four branches:
1. the seat's own area;
2. a live, not hidden registration of a form attached through `audience_form`;
3. the `access_role_area` view;
4. an `access_grant`.

It misses:
- account persons, who belong through certificates and `holds`;
- anonymous link holders, who cannot be listed at all, only counted per link;
- the area hierarchy;
- `is_hidden` in branches 3–4.

Its callers are the chat, one-to-one meetings, "Napisz do nas", the bell and the read-messages step (§7).

**Verdict:** it is not a definition of "members of a group" on its own. A usable definition is:
- members = certificate holders on the area, expanded through `holds`;
- ∪ seats per `PeopleOf`;
- ∪ link holders, as a number per link.

### 2.4 Can a leader add an existing seat or person to another area's role without the person?

| Who | Possible? | How | Limits |
|---|---|---|---|
| Account person, or a personal link role | **Yes** | `joinArea`/`GrantAsync` gives **any existing role** a certificate plus an epoch key grant. The subject only has to exist and must not be an account root; the granter must certify the area (`backend/Api/Areas/Area.Members.cs:325-420`) | The person reads the area at their next load. No new link is needed |
| Account person into a **group role** (holds) | **No** | `AddHolderAsync` needs the leader to reach the holder (`backend/Api/Roles/Roles.Edit.cs:232`) and the holder's signature (`:285`) | Only the person can add themselves, by redeeming a link |
| Seat into a role | **Only in bulk, per form** | `/members/role` then `/members/enroll`: every live seat of **that** form (`backend/Api/Forms/Form.Members.cs:390-431`). The key handover needs a browser that opens the seat key (`:440-514`) | No per-seat choice. **Removing one role from one seat is impossible** (only `AreaPurge` deletes `access_role`). A role taken off the form stays held without a key ("half-held", `Form.Members.cs:486-491`) |
| Seat into an arbitrary area (`access_grant`) | **No endpoint** | Only the mini areas of its own registration (`Form.Virtual.cs:941-951`) | — |

Consequences for religion groups:
- Students with accounts and personal links can be added one by one today, through certificates.
- Guests (seats) need a per-seat role endpoint, which is building block BB8 below.

### 2.5 Several bases, link lifetimes, `mergeCommunities`

**Several bases.** Everything is per base: progress, sessions, tasks and the class world
(`backend/Api/Cogita/Cogita.cs:507`; `frontend/src/app/cogita/classes/subWorld.ts:288-291`). But:
- the join link names only the first base (`classes.ts:186`);
- a guest is recognised only on that base's page (`frontend/src/app/seats/seatKeep.ts:373-374`);
- account students are listed only where the base matches the link (`TeacherConsole.tsx:327-332`);
- LearnerHome opens `bases[0]` (`frontend/src/app/cogita/classes/LearnerHome.tsx:72, 145`).

**Link lifetimes.**
- Personal and class links last 365 days. **No endpoint extends a link**; "Nowy kod QR" makes a new one
  (`classes.ts:217-228`).
- Expiry blocks only new redemptions and anonymous use. Accounts that joined keep access, because their edge has
  no expiry, and link seats keep access too (`backend/Api/Roles/Roles.Invites.cs:516-527`;
  `backend/Api/Forms/Seat.Own.cs:185-201`).
- An expired class code is still shown as the QR (bug B6).

**`mergeCommunities`.** It matches by key + name, drops the second part's link mark without revoking it, and
leaves an orphan link alive (`frontend/src/app/communities/communityImport.ts:367-376`). `addPeople` also matches by
key + name (`communityEdit.ts:118-128`). The JSON import matches **by key alone**, a slug of at most 40 characters,
so "Wójcik" and "Wojcik" merge (`communityJson.ts:286-297`; `frontend/src/app/areas/areaJson.ts:93-97`).

### 2.6 Why `list_pages` and `search` of the MCP connection fail

**It is a bug, not a limit of the connection.**
- I called the live tools today. `list_pages`, `get_page` and `search` fail.
- `get_access_overview` and `search_entries` work with the same connection.
- The three failing tools share one function, `PagesOfAsync` (`backend/Api/Library/AiMcp.Pages.cs:96-154`).
- `search` fails as a whole because its page part catches only `McpException`, so any other exception takes down
  the entry results too (`AiMcp.Pages.cs:404-420`; `backend/Api/Library/AiMcp.cs:749-765`).

The root cause needs the API log of api.recreatio.pl: the exception's type and message. The candidates are:
- a schema difference on production in `app.takedown` (0130), `area_profile.after_slug_id` (0133) or
  `slug.controller_area_id` (0129);
- a type mismatch in `Profiles.Read`.

The one-line repair of the blast radius: catch every exception in `PageHitsAsync`, so a page failure never empties
`search`.

### 2.7 Where the duplicate structures live

The full inventory is in §3–§7. The duplicates themselves are collected in §8.3.

---

## 3. Inventory: the doors

### 3.1 Overview

| Door | What it creates | Identity handle | What opens it | Who can open it | Expiry |
|---|---|---|---|---|---|
| **Account** | `account` + root role (kind `account`, server) + person role P (browser) | person role id | master key ← PasswordKey | the account; the service at login (§1 row 1) | session 14 days |
| **Access link, anonymous** | nothing | none (shared secret T) | HKDF(T) → link role keys | everyone with T | `invitation.expires_at` |
| **Access link joined to the account** | edge P→L (holds), `key_grant`, `invitation_redemption` | person role id | P's wrap key | the account; redemptions are listed to the link **creator** only (`Roles.Invites.cs:232`) | none (the edge has no expiry) |
| **Link person ("Przedstaw się")** | `access` origin `link` + `access_role(seat, L)` | seat id | own link key; **area epoch key** | the person; **every reader of the area** (S1) | none |
| **Form, self-registration** | `access` origin `self`, `registration`, values, `access_role` (pending) | seat id | own link key; intake RSA | the person; the office (holder of the intake role) | none |
| **Form, existing seat token** | a new `registration` on the old seat | seat id (same) | as above | that form's office opens the values, but **not the seat** if the seat lives in another area | — |
| **Form, signed in** | still a self-seat; optional `access_holder` bind (seat ↔ own role) | seat id (+ hidden bind) | as above + RSA to the bound role | the bind: the person only | — |
| **Office entry** | `registration`, `by_office=1`, **no seat** | registration id | intake | the office | — |
| **Cogita class QR** | new account + redeem / sign in + redeem / guest = link person in the class area, named "Imię Nazwisko (Klasa)" | person role id / seat id | as above | the creator's intake for progress; class readers for names | link 365 days |
| **Community personal link** | one link role per person, holding all their position roles, aim `moje` | link role id (+ person or seat once they act) | T | the person; the community root (S3) | 365 days; a **new link on every role change** |

### 3.2 Account (registration)

Trace: `backend/Api/Identity/Auth.cs:87-188` → `frontend/src/app/shell/accountCreate.ts:16-35` →
`frontend/src/app/roles/roles.ts:162-233` → `backend/Api/Roles/Roles.Edit.cs:26-152`. If the person step fails, the
account stays without a person (`accountCreate.ts:20-25`).

```
password ─Argon2id─► PasswordKey (browser; SENT at register/login, Auth.cs:211)
PasswordKey ─AEAD─► account.master_key_sealed          MasterKey generated on the SERVER (Auth.cs:116)
MasterKey ─HKDF "role-read:<root>"─► rootKey ─► root wrap/sign private keys (kind 'account', no name)
root ──holds──► person P (kind 'person', browser-made 2× RSA-4096)
  roleKey_P ─► person_value(P, field)                   (account/person.ts:65-66)
  area epoch key ─► person_release(P, field, area)      (area not in the AAD; may be a PUBLIC key)
```

### 3.3 Access link (anonymous, joined, link person)

```
T (URL #/<aim>?dostep=T; localStorage recreatio:link:v1, up to 20)        links/linkKeep.ts:23-26
 ├─HKDF "invite:proof"─► proof ─SHA256─► invitation.token_sha256           links/linkAccess.ts:105-117
 └─HKDF "invite:seal" ─► { roleKey_L, signKey_L only for admin links }
roleKey_L ─► wrap_private_L ─► key_grant L→G (role key of the given role G; sign key only with "lead")
creator C ──holds──► L ──holds──► G ──epoch grants──► area keys          links/linkAccess.ts:239-254
joined:   P ──holds (signed by P)──► L ; roleKey_L RSA-wrapped to P      Roles/Roles.Invites.cs:565-588
link person seat S (origin 'link', invitation_id, created_by = L):        Chat/Chat.LinkPerson.cs:318-345
  own link key ─► S ;  AREA EPOCH KEY ─► S  ;  S ─► link_sealed (its own link) ;  S ─► roleKey_L
  area epoch key ─► name_sealed ("Imię Nazwisko (Klasa · Szkoła)")        links/linkPerson.ts:136-176
```

Without a session the browser acts as the link roles (`backend/Api/Infrastructure/Caller.cs:37-83`). With a session
only the account counts (`Caller.cs:62-66`).

### 3.4 Form entries

```
seat S (32 B), one per self-registration                      forms/submissions.ts:119-207
  access.seat_key_sealed    = AES(own link key, S)
  access.seat_key_for_intake= RSA(intake public key of the name field's area, S)   ← office opens
  access.seat_key_for_area  = AES(area epoch, S)   (link seats; legacy office seats)
  access_holder.seat_key_sealed = RSA(bound role, S)   (made by the person; leaders see only a count)
  S ─► own_name_sealed, link_sealed, registration_value.seat_key_sealed, access_role.key_sealed,
       access_grant.sealed_blob (mini areas), seat_identity (P-256, chats)
registration (part_id, access_id ≤ 1, role_id [UI never sends], base_id, round_key, by_office, is_hidden,
              withdrawn_at [never written])
  registration_value: value_sealed = AES(V)  AAD = field id only (forms/form.ts:137)
                      wrapped_key  = RSA(intake of the field's area, V) → office re-wraps under its role key
```

`/members/enroll` gives the form's roles to every seat of that form, in bulk (`backend/Api/Forms/Form.Members.cs:390-431`).
A key handover by a member who opens the seat makes the role actually usable (`frontend/src/app/roles/memberRole.ts:161-188`).

### 3.5 Cogita class QR and progress

```
class area (kind 'class') ─ students role "Uczniowie (<class>)" reads class + BASE AREA     classes.ts:154-157
intake (private half sealed for the CREATOR'S person)                                        classes.ts:166
join link L (365 d, unlimited, aim workspace/klasa/<area>/<first base>) holds students role   classes.ts:179-190
learn_batch: K ─► sealed;  key_for_holder = RSA(person) | P-256(seat identity);
             key_for_area = RSA(intake of target area) | AES(epoch) (0136) | NULL              cogita/learn.ts:409-425
```

The three ways to join are listed in §3.1. A guest's name has the class baked in (`links/linkPerson.ts:136-137`).

### 3.6 Community personal link

`frontend/src/app/communities/communityImport.ts:271-285`:
- one `createLink(..., expiresDays: 365, aim: 'moje')` per person;
- the link role holds all of that person's position roles;
- when the sorted role set changes, a new link is made and the old one is revoked with `dropMembers`.

The root area stores the **whole** community document: `{doc, state, view}` (`communityImport.ts:162, 327`). Each
unit area stores a `UnitView` with names and positions, which its readers and link holders open
(`frontend/src/app/communities/communityCompile.ts:292-306`; `MyUnits.tsx:62`).

### 3.7 What connects entries of one human today

| Structure | What it says | Visible to |
|---|---|---|
| root ─holds→ person | the account owns persons | the account |
| person ─holds→ link role + `invitation_redemption` | joined through link X | the account; the link's **creator** (`Roles.Invites.cs:225-262`) |
| `access_holder` | "this seat is me" (made by the person with the seat link, any non-account role, no undo) | the person; leaders see a count (`Seat.cs:141-142`; `Seat.Open.cs:422-494`) |
| `registration.access_id` | an entry belongs to a seat; several forms can share one seat | the office |
| `access.invitation_id` | the seat came through link X | area readers |
| `learn_batch.holder_role_id` XOR `holder_access_id` | progress belongs to a role or a seat | holder; area intake |
| `chat_message.author_*` | who spoke | chat readers |
| seat reused in **one browser** | `personFor` (`links/linkPerson.ts:110-122`) | the device |

Missing pieces:
- Nothing joins two seats of one human.
- Nothing joins a seat to an account for a leader.
- Nothing joins progress made as a role with progress made as a seat.
- Anonymous link holders have no identity at all.

---

## 4. Inventory: groups

### 4.1 Every way a group arises

| # | Shape | Storage | Entry point | Members are | Levels |
|---|---|---|---|---|---|
| 1 | Plain area | `area`, `area_epoch`, `key_grant`, `certificate` | `POST /workspace/area` (`Areas/Area.Create.cs:44-293`); `areas/NewArea.tsx` | roles with a live certificate (`Area.Members.cs:170-176`), then persons behind them through `holds` | `parent_area_id`, nothing inherited |
| 2 | Area with a kind (0133/0134): event, group, organisation, course, school, class | `area_profile` | `POST /workspace/area/{id}/profile` (`Areas/Profiles.cs:228-253`); `workspace/Starters.tsx` | fixed kind roles (organisers, helpers, participants, members, leaders, learners, students, teachers), each with one shared link (90 days; 365 days for learners) | children list (`Profiles.cs:182-214`) |
| 3 | Community unit (0137) | area + `area_setup` (sealed document, history of 20) | `communities/*`, `Areas/Area.Setup.cs` | `doc.persons[].places`; one link role per person | the document tree = the area tree; rights written out as certificates (`communityCompile.ts:243-286`); automatic subgroups and councils |
| 4 | School class (0134) | area of kind `class` under `school` | `areas/SchoolTools.tsx:62-82` | roster **form** `uczniowie` (entries); shared roles `students`/`parents`, not linked to the roster | school > class; teachers role joined as admin to each class one by one |
| 5 | Cogita class | area of kind `class` **under the base area**, role key `students` | `cogita/classes/classes.ts:136-176` | QR seats + accounts that redeemed **my** link | none to the school |
| 6 | Course | area of kind `course`, role `learners` | `Starters.tsx:140` | link holders | — |
| 7 | Role of kind `group` | `role`, `role_edge` | `/workspace/roles`, holders | holders; **hidden from the leader if they come from other accounts** (`Roles.cs:227-228`) | role graph |
| 8 | Form member roles / virtual areas (0091/0120) | `module_role`, `virtual_area`, `area_instance` | form settings | the form's seats | one mini area per entry and rule |
| 9 | Chat of kind `group` | its own top-level area | `chat/chat.ts:736-770` | invitees | none |
| 10 | Helper areas ("Napisz do nas", organisers, personal "Tylko ja") | area | various | chosen roles | — |
| 11 | `form_group` | folder of **forms** | 0096 | — | — |
| 12 | Phone contact "groups" | string labels in sealed contacts | `phone/contactStore.ts:95` | — | — |

Shapes 4, 5 and 6 share the kind `class` and the role key `students`/`learners`. Cogita treats **any** area with a
`library base-<id>` key as a class (`cogita/classes/classModel.ts:33-47`). That gives three classes that do not know
each other.

### 4.2 Levels

**The service inherits nothing.** `MayAsync` is exact-scope (`Area.cs:113-140`).

Where levels exist anyway:
- **Communities** write them out. Every `lead` position gets admin plus all epoch keys on every unit below
  (`communityCompile.ts:259-261`, executed by `joinArea` in `communityImport.ts:218-240`).
- **Schools** do the same by hand.
- **Implicit levels per module**, each with its own depth:
  - data controller (16);
  - one-to-one meetings with seats below (`Audience.cs:116-143`);
  - bookings (`Bookings.Offers.cs:183-195`);
  - event lists (32);
  - Cogita answer areas (`Cogita.cs:194-206`);
  - duties (16);
  - the re-parent loop check (64).

**Re-parenting** (`Area.Setup.cs:202-260`):
- It needs admin on the area and on the new parent, but **not** on the old one.
- It changes only `parent_area_id` and writes **no history**.
- The controller history is therefore wrong (`Controllers.cs:81-95`), and pages stay at the old address.

### 4.3 Time

| Column | Written? | Read? | Usable as an end? |
|---|---|---|---|
| `certificate.expires_at` | always 2 years (`areas/area.ts:258`) | everywhere | **No.** Renewal revives expired certificates (`Area.Renew.cs:42-52, 142-150`) |
| `role_edge.expires_at` | **never** (`Roles.Store.cs:199-216`; the browser signs NIL: `roles/roles.ts:92-108`) | ~11 queries (`Roles/RoleEdges.cs:13-14`), but **not** the view `access_role_area` (`Sql/0091_role_access.sql:92`) | Almost: write, sign, fix the view |
| `access.expires_at`, `access_holder.until` | never | some | no |
| `invitation.expires_at` | 1–3650 days | `Roles/HeldLinks.cs:56-58` | only until redemption |
| `area_profile.archive_mode/archived_at` | yes | closes forms only (`Profiles.cs:469-470, 727-744`) | not for memberships |

Community `life.yearUntil` ends only the weekly series; `life.yearFrom` and `Position.term` have no effect
(`community.ts:53, 153-188`). **No rollover exists anywhere.** COMMUNITIES.md:60 suggests renaming classes by hand.

---

## 5. Inventory: people lists

Identity codes:
- R = role, through a certificate
- S = seat
- Reg = registration, possibly without a seat
- L = Cogita holder
- CP = community person
- C = phone contact
- N = name text only

| List | Component | Source | Shows | Clickable? |
|---|---|---|---|---|
| Area "Osoby" | `areas/AreaPage.tsx:357-405` | `/area/{id}/members`, certificates (`Area.Members.cs:170-176`) | **roles**, kind tag; seats in another tab | no ("Usuń") |
| Form office "Osoby" | `forms/FormPeople.tsx:266-338` | registrations | Reg | name no; "Więcej" opens the inline panel |
| Page module "Lista osób" | `pages/parts/entries.tsx:97-98` | entry desk | Reg | → person page `?wpis&z` |
| Lista obecności | `steps/TaskSheet.tsx:139` | desk rows | Reg | no |
| Form links / seats | `forms/FormLinks.tsx:212-247` | `/area/{id}/seats` | S | send/relink/"Napisz" |
| School class roster | `areas/ClassTools.tsx:282-369` | form `uczniowie` | Reg | → form office |
| Cogita class console | `cogita/classes/TeacherConsole.tsx:315-347, 412-433` | `loadSeats` (no origin filter) + redeemers of **my** links + member names | S, R | no |
| Cogita sessions / contest / follow | `cogita/classes/ClassRoster.tsx:41-83`, `Sessions.tsx:392`, `contest/ContestHost.tsx`, `follow/FollowBar.tsx:79` | join events | session ids | no |
| Cogita Postępy → Osoby | `cogita/Progress.tsx:365-392` | batches + `learnerNames.ts` (heuristic search over areas) | L, only those who answered | **yes**, only to the Cogita learner page |
| Chat members | `chat/ChatSettings.tsx:113-135` | certificates | R; **seats missing** | no |
| Chat authors | `chat/ChatLog.tsx:881-888` | message ids | R, S | **no** |
| Calendar people | `calendar/PeoplePicker.tsx:25-40`, `EventDetails.tsx:277` | area members | R | no |
| Bookings | `bookings/Reservations.tsx:269, 307` | claims | S, R, N | no |
| Mass "Dopisz osobę" | `masses/MassTerms.tsx:313-336` | `loadSeats` of **every** area, one RSA per seat | S | pick |
| Community "Osoby" | `communities/CommunityView.tsx:160-224` | sealed document | CP | editable |
| Kartoteka, contacts, public "Osoby" module | `registry/Kartoteka.tsx`, `phone/ContactsApp.tsx`, `pages/parts/people.tsx` | own docs | H, C, N | no |

**Existing person views to reuse:**
- `EntryPanel` with its closed list of sections (`forms/entryDesk.ts:427-445`).
- The page-subject **registry** `SUBJECT_KINDS` (`pages/pageSubject.tsx:28-44`). Its header already expects "a group".
- The leaders' portal `office` renderers (`pages/parts/seat.tsx:56-160`). **`seat-learn` has no office renderer**
  (`pages/parts/cogitaViews.tsx:640`), so a candidate's Cogita progress is invisible there.
- `Zone` ("who sees this", `seats/SeatBar.tsx:197-205`).
- The Cogita learner page (`cogita/Progress.tsx:425-470`).

None of these link to each other.

---

## 6. Inventory: task systems

| # | UI name | Storage | Target | Done lives in | Bell |
|---|---|---|---|---|---|
| T1 | **Zadania** (nav), "Nowe zadanie", also "task from a message" | `task`, `task_done` (0054/0055/0066) | an **area**; one done-mark per occurrence for everyone (`0054:151`) | `task_done` (+ who ticked) | yes |
| T2 | Znaczniki, automatic steps "Potwierdź dane"/"Uzupełnij" | `form_step mark` + `step_mark` (0047); automatic = derived (`steps/steps.ts:558-603`) | every entry of **one form** | `step_mark` (`by_role_id` always NULL, `Form.Steps.cs:327-330`) | office overdue only |
| T3 | Zadania dla osób / Zadania osoby / Twoje zadania | `form_step task` + `task_day`, `task_answer` (0098/0141) | one form | `task_day`; `/task` endpoints have **no caller** | no |
| T4 | Zaproszenia / Lista obecności / Funkcje | `form_step` + `task_duty` + `task_presence` (0099) | one form × one appointment | `task_presence` | no |
| T5 | Wybierz termin | `form_step booking` | one form | derived from `claim` | office |
| T6 | Przeczytaj wiadomości | `form_step chat` | one form | derived | chat |
| T7 | Naucz się | `form_step learn` | one form | `step_mark` from Cogita | learn due |
| T8 | rounds "Uzupełnij" | `registration.round_key` | one form | registrations | alerts |
| T9 | **Zadaj / Zadania** (Cogita) | `cogita_session task` (0144) | **one class** (`cogita/lesson/MapClassTools.tsx:261`) | **never stored**: computed on the learner's device; the teacher has no "who did it" | no |
| T10 | Zadanie domowe — {klasa} | paused lesson session | one class | progress | no |
| T11 | Session "We własnym tempie" | `cogita_session async` | area | events | no |
| T12 | Zadanie dla klasy (school) | free text `homework` on a delivery (`areas/school.ts:124-133`) | one class | **nowhere** | chat message |
| T13 | Sprawy | derived | admins | — | yes |

Attendance is stored in six places:
- `task_presence`
- `calendar_presence`
- `occurrence_record`
- the school "obecność" sub-form
- the Cogita room pulse
- claims

T2–T8 are already one model (`form_step` with kinds) but are tied to one form and keyed by registration. T7 and T9
are the same idea on two models: "reach a Cogita target by a date".

---

## 7. Inventory: chats and "its people"

| Kind | Area | Members (read) | Write | Seats | Link holders |
|---|---|---|---|---|---|
| `area` (together) | one per area (`Sql/0080_audience.sql:61-62`) | certificates on the exact area (`backend/Api/Chat/Chat.cs:173-190`) | readers | via `PeopleOf` | read; write after introducing themselves |
| `channel` | one per area | same | write/admin | read | read |
| `seat` (one-to-one) | one per (seat, area) | **all** readers of the area | readers + the seat | that seat | no |
| `group` | own top-level area | invitees | policy (a `group` with policy `writers` is also called "Kanał") | no | read |
| `direct` | own area, pair key | two roles | both | no | no |
| `self` (Notatki) | personal area | owner | owner | no | no |

**The chat key.** Nothing is stored for members: `HKDF(epoch key, "chat:<id>:<epoch>")` (`chat/chat.ts:334-342`).
Seats get `chat_seat_key`, wrapped to their P-256 identity by any member's browser (`Chat.Seats.cs:41-133`).

**Membership is computed in eight copies of the same certificate SQL.** Seat membership has five variants, each
answering a little differently (§8.3).

**Notifications use two different membership rules:**
- the form digest uses key grants (`Calendar/Agenda.cs:131-149`);
- form push uses certificates (`Notifications/Push.cs:101-107`).

Seats and link holders are never pushed. An account that owns a seat gets no digest for that seat's chats.

**Nothing sends to several groups.** `postToClass` targets one class (`areas/school.ts:441-457`). Forward has one
target. A calendar item has one visibility area (`Calendar/Calendar.Items.cs:14-15`). The only fan-in is
`audience_form`, which brings many forms' people into one chat.

---

## 8. The mess

### 8.1 Security and privacy defects (fix regardless of design)

| # | Defect | Effect | Evidence |
|---|---|---|---|
| **S1** | `/workspace/area/{id}/seats` returns `seat_key_for_area` and `link_sealed` to any account with **Read**. A link person's seat key is sealed under the area epoch key, which every reader holds | Every reader can open every link person's seat key, then their personal link and their chat identity, and act as them. In a Cogita class every student with an account can act as any guest classmate. Already-exposed keys cannot be recalled | `backend/Api/Forms/Seat.cs:122, 139-156`; `frontend/src/app/links/linkPerson.ts:167-168`; found independently by three readers |
| **S2** | `MayTouchAsync` checks only reachability, and guards only roles that are themselves link roles. `RevokeAsync`, rename and retype rely on it. `AddHolderAsync` has no "leads the role" check | Anyone who redeemed a role link can revoke, rename or retype the given role, add holders to it, and mint links the creator neither sees nor can revoke. `dropMembers` leaves those links alive. A student can revoke "Uczniowie" (API path certain; the learner-shell click path is not confirmed) | `backend/Api/Roles/Roles.Store.cs:25-46`; `Roles.Edit.cs:232, 285, 539`; `Roles.Invites.cs:232, 635-652` |
| **S3** | The community root stores `{doc, state, view}` under the root epoch key. `subunitsSee` gives every position below read on the root | Every member link decrypts the full roster, including `leadersOnly` fields (diet, health, parent, birth date) | `frontend/src/app/communities/communityImport.ts:162, 327`; `communityCompile.ts:269-272`; `community.ts:80-83`; `MyUnits.tsx:62` |
| **S4** | A person release can be sealed under a published (public) epoch key | Phone or address published | `frontend/src/app/account/person.ts:192-204`; no check in `backend/Api/Identity/Person.cs:327-403` (compare `Names.cs:63`) |
| S5 | The students role reads the whole **base area** | Students open everything sealed there (chats, calendars) | `cogita/classes/classes.ts:156` |
| S6 | Certificate renewal revives expired certificates | A removed-by-time member comes back | `backend/Api/Areas/Area.Renew.cs:42-52, 142-150` |
| S7 | The service receives the PasswordKey and generates the master key | Trust in the service, contrary to the comment (outside this task; noted for completeness) | `Identity/Auth.cs:116, 211` vs `:22-23` |

### 8.2 Bugs

| # | Bug | Evidence |
|---|---|---|
| B1 | MCP `list_pages`/`get_page`/`search` fail (§2.6) | `Library/AiMcp.Pages.cs:96-154, 404-420` |
| B2 | Deleting an entry that has a mini area fails on a foreign key (no `area_instance` delete, no cascade) | `Forms/Form.Office.cs:320-352`; `Sql/0120_virtual_areas.sql:134` |
| B3 | Learning in Nauka sends answers to the alphabetically first class or course only | `cogita/classes/classes.ts:123-125` |
| B4 | A class with several bases: LearnerHome and `renewJoinLink` use `bases[0]` | `LearnerHome.tsx:72, 145`; `classes.ts:220` |
| B5 | Co-teachers cannot open progress or see the QR and account roster | `classes.ts:166, 207`; `TeacherConsole.tsx:278` |
| B6 | An expired class QR is still shown | `classes.ts:201-209`; `TeacherConsole.tsx:264-268` |
| B7 | Communities merge different people by name (JSON: by key alone); a merge leaves an orphan link | §2.5 |
| B8 | Re-parenting writes no history; controller answers for past dates change | `Area.Setup.cs:202-260`; `Controllers.cs:81-95` |
| B9 | `is_hidden` is honoured in 2 of 4 `PeopleOf` branches; hiding ends roles but not mini-area access | `Areas/Audience.cs:105-111` |
| B10 | Read receipts drop seats whose area ≠ chat area | `Chat/Chat.Features.cs:279` |
| B11 | A one-to-one chat can get policy `writers`, muting the person | `Chat.List.cs:265`; `ChatRules.cs:43` |
| B12 | `access_role` keeps the first form; hiding that entry ends a role a second form also gives; a role taken off the form becomes "half-held" | `Forms/Form.Members.cs:76, 416, 486-491` |
| B13 | A seat used for another area's form cannot be named, relinked or keyed by that office | `Forms/Form.Submit.cs:189-209`; `Form.Members.cs:98-103` |
| B14 | A guest's sealed name contains the class name; it breaks on rename or rollover | `links/linkPerson.ts:136-137` |
| B15 | Joining a class as an account uses `personsOf(graph)[0]`; `GraphAsync` has no ORDER BY, so "the first person" is random | `ClassPage.tsx:200`; `Roles.Store.cs:70-75`; `core/me.ts:52-53` |
| B16 | Deleting a class purges students' own copies of their progress (one row carries both keys); the comment says answers stay | `Areas/AreaPurge.cs:314`; `TeacherConsole.tsx:201` |
| B17 | Form answers are not bound to their registration in the AAD | `forms/form.ts:137` |
| B18 | A Cogita class that is also a 0134 class shows two student lists; the console has no origin filter (UNSETTLED until driven) | `areas/AreaKindPanel.tsx:240`; `TeacherConsole.tsx:325` |

### 8.3 Duplicate structures

| Duplicate | Where |
|---|---|
| Three "classes": 0134 class, Cogita class, course | §4.1 rows 4–6 |
| Areas **and** Wspólnoty as two entrances to the same areas | `shell/WorkspaceFrame.tsx:95, 109` |
| Four ways to compute a class's people | `useStudents`, `studentsIn`, `areaProgress`+`learnerNames`, contest entrants |
| 13 task systems with 5 meanings of "Zadanie" | §6 |
| Attendance in 6 places; the celebrant in 3 | §6 |
| Membership SQL in 8 copies; seat membership in 5 variants | `Chat.cs:117-142`, `Area.cs:113-140`, `Audience.cs:282-286`, `Chat.LinkPerson.cs:167-171`, `Chat.List.cs:66-70`, `Notify.cs:304-308, 346-349`, `Push.cs:95-107`, `Workspace.cs:316-318`; seats: `PeopleOf`, `Chat.Features.cs:279`, `Cogita.Events.cs:312`, `MayMeet`, `Form.Extension.cs:220-240` |
| More than ten name stores | role display name, `person_value`, `person_release`, `area_member_name`, `access.name_sealed`/`own_name_sealed`, answers, `claim.holder_name_sealed`, community doc, Kartoteka, contacts, join events, `invitation.label` |
| Six fallback labels for one unknown person | "Account …", "person abcd", "Person without a name", `slice(-6)`, `slice(-4)`, "someone" |
| Two kinds of link | invitations (link roles) and seat links (`access.token`) |
| `module.member_role_id` next to `module_role` | `Form.Members.cs:336-342` |

### 8.4 One word, many things — one thing, many words

| Word | Meanings |
|---|---|
| group / grupa | 8: role kind, area kind, chat kind, form folder, form subject, contact label, Cogita variant group, community subgroup |
| Zadanie | 5: T1, T3, T9, T10, T12 |
| duty | 4: `calendar_presence.duty`, `task_duty` "Funkcje", Sprawy, `dutyRecords.ts` |
| presence | 3: `chat_presence`, `calendar_presence`, `task_presence` |
| Kanał | channel kind; a `group` chat with policy `writers` |
| Kroki | form steps; community setup steps |
| person | a human (kind `person`); the account root (`account.person_role_id`, `MakePersonRole`) |
| member | old role kind; community right (= write); kind role `members` |
| one seat | `access`, seat, Platz, miejsce, osoba z linkiem, link person, Wpis |
| one area | area, obszar, Bereich, unit, jednostka |
| leading | lead = admin = holds ("Owner" in the UI) |

### 8.5 Dead branches

- Columns that are read but never written:
  - `role_edge.expires_at`
  - `access.expires_at`
  - `access_holder.until`
  - `registration.withdrawn_at` (every filter on it is inert)
- Never read: `seat_key_for_office`.
- Unreachable:
  - origin `office`;
  - `seat_level` (a visible setting with no effect);
  - the `registration.role_id` path (the UI never sends it).
- `claim_sha256`: the receipt is shown to the user but can never be redeemed.
- `/task` endpoints have no caller.
- Unused values:
  - epoch reasons `member_added`, `member_left`, `rotation`;
  - `key_grant` kinds `shared_view` and `data`;
  - edge kinds `read`, `write`, `inherits`, `supervises`.
- Community switches with no reader:
  - `tools.*`
  - `talk.direct`
  - `visibility.default`
  - `structure.founders`
  - `life.yearFrom`
  - `Position.pair`/`assign`/`term`
- The Audience promise "calendars and pages plug in" (`Audience.cs:26-29`).
- `area_setup.role_id` is always NULL.

### 8.6 Documents vs code

| Document says | Code does |
|---|---|
| ARCHITECTURE.md Keys: "an expired edge gives no reach in every query" | the `access_role_area` view and account deletion ignore expiry |
| `Sql/0035_area_shape.sql:13-20`: "who goes inside must stand outside" | the requirement was removed (`Area.Members.cs:397-407`) |
| COGITA.md:2252: teachers read the Przyjęcia | only the creator's person can (`classes.ts:166`) |
| COGITA.md:2263: answers in Nauka go to the class | only the first class (`classes.ts:124`) |
| COGITA.md:2270: students do not read the class keys | the students role reads the class area (`classes.ts:156`) |
| COMMUNITIES.md:13 sells the visibility default | no reader |
| `Chat.cs:12-24`: no own member list, no `channel` kind | `audience_form`, `chat_seat_key`, `channel` exist |
| `Chat.LinkPerson.cs:22-23`: the name is plaintext | sealed since 0097 |
| `Kernel/MessageRecord.cs:15-17`: signed on the server | signed in the browser (`chat/chat.ts:533-535`) |
| `Roles.Invites.cs:599`, `AccessLinks.tsx:21-23`: revoking takes the key for new content | no rotation exists |
| `Form.Submit.cs:86-90`: the claim receipt is "the only way back" | no endpoint redeems it |
| `Sql/0022_seat.sql:368`: the holder is kind person | any non-account role (`Seat.Open.cs:441-452`) |

### 8.7 The earlier proposals page, re-checked

| Earlier finding | Now |
|---|---|
| Same name in two units → one person | **CONFIRMED**, and the JSON import is worse (key only) |
| Personal and class links end after a year, no extension | **CONFIRMED** no extension. **CHANGED:** expiry blocks only new joiners and anonymous use; joined accounts and seats keep access |
| Two classes with one base: answers count only for the first | **CONFIRMED** (and courses count as classes) |
| A read-only teacher has no Classes tab | **CONFIRMED**; a page module is a side door |
| Joined through a shared link → cannot be removed alone | **CONFIRMED** |
| A class with several bases opens only the first | **CONFIRMED** |
| `RolesOfAsync` stale plan after a large import | not re-checked (production not inspected) |
| The "People" tab shows roles | **CONFIRMED** |
| Community switches without effect | **CONFIRMED** (§8.5) |
| Moving one person: 61 s and a new link vs 45 ms with `addHolder`/`dropHolder`, same link | consistent with the code. The link role holds the position roles, so re-pointing them keeps the link |

---

## 9. The target as experience

**Person window.** A click on any name opens it as a side sheet: in chat, Cogita progress, the form office, the
calendar, people lists, communities.

- **Header:** the best name the viewer can open, and the entries it is made of. Each entry has an icon for how it
  came in: Konto, Zgłoszenie (form), Link osobisty, Kod klasy, Link do czatu.
- **Sections in a fixed order:**
  1. how they came in;
  2. groups;
  3. form entries and answers;
  4. tasks and steps;
  5. next meeting;
  6. conversations;
  7. Cogita (world made? progress, due);
  8. notes for leaders.
- Each section is delivered by its module and says who can see it (the `Zone` pattern).
- Something the viewer cannot open is a muted line, "1 more entry — not open to you". It is never an error.
- At the bottom: "Same person?" suggestions, and "Connected by you on 3.12, undo".

**Group window.** The same shell:
- header (kind, the chain of parents, leaders);
- People (each opens the person window);
- Sub-groups;
- Things (chat, next meetings, forms, tasks, Cogita: the class console lives here);
- History (who joined and left when, renames, rollovers);
- a gear that opens **Settings → Access and keys** (roles, links, seats, AI access, data controller, JSON, delete).

Daily work never shows keys.

**Connecting entries.** Suggestions come from equal sealed names, opened in the browser, never on the server.
"Same person" and "not the same" are each one click, remembered, and undoable. The entries stay separate. An entry
that is already one seat (several forms through one token) is shown as one without asking.

**Addressing.** One picker everywhere, with these choices:
- a person;
- groups;
- saved groups-of-groups ("Wszystkie klasy 2026/27");
- a cross-cutting group (a religion group);
- "only leaders".

The picker shows the receiver count after de-duplication. Replies stay in each receiver's own group.

**Time.** Every membership shows from–until. A group can have an end ("task group until 30 June"). "New school
year" is a wizard: a preview table (old name → new name, archived, new), then "apply", then a history entry.

**Levels.** The tree of groups (Rejon > Kręgi; Oaza > teams > task groups):
- A coordinator sees down through written-out rights.
- A circle leader sees their circle.
- "Move to another Rejon" is one action that moves the access too and records it.

**Shared editing.** Every page and block shows "Edytują: … · Publikuje: …". An editors group is just a group.

**Words.**

| Today | Proposed (en / pl) |
|---|---|
| area, obszar, unit, jednostka | **Group / Grupa** |
| Wspólnoty view | **Structure / Struktura** (editor of a group tree) under Groups |
| seat, access, Platz, miejsce, osoba z linkiem | **Entry / Wejście** (Zgłoszenie for a form entry) |
| position, group role, area role | **Role / Rola** in a group |
| invitation / access link | **Access link / Link dostępu** (into a group) |
| seat link / personal link | **Personal link / Link osobisty** (to one entry) |
| Zadanie (T2–T11) | **Task / Zadanie**: done per person |
| Zadanie (T1, area chore) | **Duty / Dyżur**: done once for everyone |
| homework text (T12) | becomes a Task |
| lead / admin / Owner | **leads / prowadzi** |

---

## 10. The target as structure — designs

### 10.1 Building blocks

| Block | What | New? |
|---|---|---|
| **BB1 Entry refs** | `{person: roleId} \| {seat: seatId} \| {link: roleId}`. Every click source already holds one: chat `authorPersonId`/`authorSeatId`; Cogita holder `r:`/`s:`; office row `seatId`; members `roleId`; claims `access_id`/`role_id`; community `linkRoleId` | frontend only |
| **BB2 Section registry** | `people/sections.ts`: `registerPersonSection({id, order, load(refs, ctx) → shown \| locked \| none})`, the same for groups. Modeled on `pages/pageSubject.tsx` `SUBJECT_KINDS` and `pages/parts/registry.ts`. Each module ships one file (`forms/personSection.tsx`, `chat/…`, `calendar/…`, `cogita/…`, `steps/…`, `communities/…`) | frontend only |
| **BB3 Where-calls** | `GET /workspace/where/seat/{id}`, `GET /workspace/where/role/{id}` → `[{thing, id, areaId}]`, under the restrictions below | one backend file |
| **BB4 Same-person marker** | sealed rows `{verdict: same \| different, a, b, note}` in a **leaders' area** (§10.3), one row per pair, undo = `removed_at` | table 0147 |
| **BB5 Group window** | people of a group = certificates (names from `area_member_name`, `UnitView`) ∪ seats (`loadSeats`/`PeopleOf`) ∪ link redemptions ∪ link holders as a count | frontend + one guard change (Q3) |
| **BB6 Groups made of groups** | an area whose members are **other groups' roles** (`joinArea` per role: one RSA wrap + one signature each, **no new role**). Sealed once, one key-grant "envelope" per member group, de-duplicated by construction (one reader = one person). Kind `group` with card flag `of: 'groups'`; a temporary one has an end | existing endpoints |
| **BB7 Membership time** | holds edges: write and sign `role_edge.expires_at` (the Kernel record already signs `expiresAt`, `Kernel/SignedRecords.cs:91`), honour it in `access_role_area`. Group end: archiving revokes non-leader certificates (no keys needed), and renewal skips archived groups and never revives expired certificates | code + view 0148 |
| **BB8 Per-seat roles** | `POST /workspace/seat/{id}/roles` add/remove (`access_role` with `module_id` NULL = "by hand", as 0091 already says) + key handover | code only |
| **BB9 Link that stays** | community and person moves re-point the holds of the person's link role (measured 45 ms, 2 requests) instead of issuing a new link | frontend only |
| **BB10 Cohort rollover** | a pure plan (rename, archive, create, exceptions) shown as a preview, applied with existing endpoints, recorded in the root's sealed setup history | frontend only |

**Restrictions on the where-calls** (they make it reveal nothing new):
- **R1:** accounts or link callers only, never seat tokens.
- **R2: no traversal.** A role id matches rows whose subject, author or holder is that id; a seat id matches rows
  with that `access_id`. Never expand through `role_edge` or `access_holder`: who stands behind a group role, and
  who holds a seat, is hidden from leaders today.
- **R3:** each reported thing passes the same check as its existing list endpoint (`Area.MayAsync` per area,
  `MayOfficeAsync`, the chat readers check).
- **R4:** the same row filters: live certificates, sent messages, `key_for_area IS NOT NULL`.
- **R5:** no counts of hidden places, except "something is here" inside a thing the caller already sees (precedents
  exist: `Cogita.cs:565-582` `hiddenAreas`, mini areas with `myLevel` null).
- **R6:** an unknown id and an id with nothing visible get the same answer.
- **R7: one id per GET.** A batch would tell the service which ids a sealed marker joins. A GET is also kept for
  offline use.

Under R1–R6 every row the call returns is one the caller could already assemble from the existing endpoints, area
by area. You were right that the relations are plaintext in the tables. But plaintext is not the same as visible
to the caller: `access_holder` and foreign `holds` edges are hidden today. So the call must not walk them.

### 10.2 Design A — "Windows only" (minimal)

**What it is.**
- BB1–BB5: person window and group window, section registry, clickable names in every list of §5, where-calls,
  markers.
- No change to how anything is done.

**Migration.** One additive table (0147). A variant with no migration at all keeps markers in the account's sealed
prefs (`core/prefs.ts`). They would then be private to one leader and not shared with co-leaders.

**What it solves.** Scenarios 1, 2, 9 and 10 fully. Scenarios 5 and 6 for *seeing*.

**What it leaves.** Anything across groups, time, rollover, leaving and the duplicate class shapes.

### 10.3 Design B — "One shape for groups, windows over everything" (recommended)

Design A plus the following.

**1. Groups are areas, always.**
- A selection of groups, a cross-cutting group, a temporary task group and "only leaders" are each a group made of
  groups (BB6).
- The picker resolves targets to roles. It reuses a saved group or makes a temporary one with an end date.
- A message goes to that group's **channel** (only leaders write). Each receiver gets "reply in my group", which
  opens their own group's chat or their one-to-one chat. So replies stay inside each group (DECISION: channel+reply
  vs a copy per group; the copy needs no new group but shows the message twice to someone in two groups).

**2. One class.** A class is an area of kind `class`. Its people are:
- the roster entries (seats);
- QR guests (seats);
- accounts that joined.

How the pieces fit:
- `createClass` attaches to an existing 0134 class, or makes one under the school.
- A base is attached through `KindBases`.
- The class intake is sealed for the class's **lead role**, not the creator's person, which fixes B5.
- Cogita "Teach" is the class's group window with the Cogita section open: the current `TeacherConsole` becomes that
  section.

**3. Leaders' area per structure.**
- Each top group (Bierzmowanie, Oaza, DK Rejon, school) gets, or reuses, an area that only its leaders read: for
  example the existing "Koordynator Bierzmowania" area.
- Markers (BB4) and leaders-only notes live there.
- Its data controller answers for them.

**4. Time (BB7):** memberships with an end; groups with an end.

**5. Leaving:** one action, "Remove from group", that walks all routes of all the person's entries in that group:
- certificates;
- holds edges into the group's roles: a role's leader may revoke an edge **into** the role they lead, which is new;
- seat roles (BB8);
- mini-area grants;
- the personal link: it is re-pointed, not revoked.

It finishes with a plain list of what cannot be taken back.

**6. Rollover by cohorts (BB10).** Nobody moves, so no link changes. Exceptions such as a repeated year or a class
change use BB8, BB9 and certificates.

**7. Communities** become the Structure editor inside Groups:
- persons are matched only by an explicit identity;
- moves re-point links (BB9);
- the root stores the whole document only in the leaders' area, which fixes S3.

**8. Settings move:** roles, links, seats, keys, AI access and the controller go behind the group window's gear. The
sidebar's "Obszary" and "Wspólnoty" become one "Grupy".

**Migrations:**
- 0147 `person_link`;
- 0148 the view `access_role_area` with edge expiry and revoked seats.

No new cryptography.

### 10.4 Design C — "One person, one key" (deep)

Design B plus the following.
- **A person card per human:** a P-256 key pair made in the coordinator's browser (cheap, like `seat_identity`,
  0053), with its private half in the leaders' area. Every entry is bound to it by a sealed binding.
- **Progress readable across entries:** a batch is wrapped for the card and for several areas, using a new table
  `learn_batch_area` instead of the one `key_for_area`.
- **Messages to a card** (ECDH).
- **Key rotation on leaving:** a new epoch, writes accepted only at the current epoch, seat grants per epoch, chat
  seat keys re-delivered.
- **EC keys for new personal links:** a new `key_layout`.

**Cost.** Several migrations, Kernel changes, and the risk of a key-format change on live data.

**When.** Only if B is not enough: for example, if a religion-group teacher who does not lead the classes must see
progress, or if a group needs real exclusion of those who left.

### 10.5 Considered and rejected

- **D — One big area per structure, groups as labels.** It is fast and simple. But every member holds the same key,
  so the walls between circles or teams would be only promises of the service. It fails scenarios 5, 6 and 8.
- **E — The community document as the directory of every person.** It already has persons, units and links.
  Against it:
  - it is edited as one whole document (OFFLINE.md:28-30 forbids keeping such documents);
  - one re-import costs roughly 20–35 requests per unit (`communityImport.ts:86-328`; `areas/areaImport.ts:112-519`);
  - it already leaks at the root (S3).

  Kept from it: communities as the *editor* of a group tree, not the registry of people.

### 10.6 Religion groups: a real group or a saved selection?

| | Real group (area) | Saved selection |
|---|---|---|
| Own chat, calendar, Cogita tasks, history | yes | no (it sends into the member groups) |
| Members | individual students: person roles and personal link roles through certificates **today**; guests through BB8 | whole groups |
| Cost to create | 1 area + 1 wrap and 1 signature per member | nothing |
| Right when | it meets, lasts a year, and has its own life (a religion group, an Oaza team) | a one-off message or appointment to "all 14 classes" or "all leaders" |

Recommendation: a religion group is a **real group made of individual students**. "All classes" is a saved group made
of groups. Both are the same thing technically (BB6), which is the point.

### 10.7 Your candidate direction, item by item

| Item | Keep / change |
|---|---|
| Layer 1: windows, sections, marker, one service call | **Keep**, with three changes: one GET per id under R1–R7 instead of a batch call; "something is here" only inside things already visible; the marker needs one small table and a leaders' area |
| Layer 2: picker, sealed once with one envelope per group | **Keep, cheaper than expected.** A group made of groups *is* "one envelope per group": a key grant per member role. No new crypto. Bulk moves = re-pointing holds (the link stays) + per-seat roles. Rollover = renaming cohorts, not moving 80 people |
| Layer 3: link that stays, rotation, faster keys | **Split.** The link that stays moves to Layer 2 (BB9 works today). Rotation and EC keys stay in Layer 3 (Design C) |
| Teach as the class's group view | **Keep**, plus fixing co-teachers (B5) and first-class routing (B3) |
| Religion groups | real group, made of students (§10.6) |

---

## 11. Scenarios

| # | Scenario | A | **B** | C |
|---|---|---|---|---|
| 1 | Click a name in the Bierzmowanie chat → answers, tasks, next meeting, Cogita | pass | pass | pass |
| 2 | Connect class QR learner + form entry once, undo | pass (DECISION Q1) | pass | pass, stronger |
| 3 | Task to 1 / 3 / 14 classes / a religion group, once per person, answers per class | no | pass (limit below) | pass |
| 4 | Yearly rollover, history, links unbroken | no | pass | pass |
| 5 | Oaza with a temporary task group with an end; leaders see their own | see only | pass | pass |
| 6 | DK levels; a circle moves to another Rejon | see only | pass (old keys stay with the old leader) | pass (rotation) |
| 7 | Shared editing of a page/block | unchanged | pass (rules visible; drafts = DECISION Q5) | pass |
| 8 | Someone leaves | explained only | pass (one action + plain list of what stays) | pass + key cut |
| 9 | Viewer without keys sees "something is here" | pass | pass | pass |
| 10 | App opens from sealed offline copies | pass | pass | pass |

**Design B, scenario by scenario**

**1. Name in the Bierzmowanie chat.**
- The author line becomes a button, `onPerson({seat|person})`, in `frontend/src/app/chat/ChatLog.tsx:881-889` and
  `chat/chatAuthor.ts`.
- Sections:
  - forms: reuse `EntryPanel` parts from `forms/FormPeople.tsx` and `forms/entryDesk.ts`;
  - tasks: `steps/StepList.tsx` `PersonSteps`;
  - next meeting: `task_presence`/`form_step` items, the group calendar, claims;
  - Cogita: `cogita/Progress.tsx` learner page as a section, plus the missing `seat-learn` office renderer in
    `pages/parts/cogitaViews.tsx:640`.
- Where-calls: `backend/Api/Areas/Where.cs` (new).
- Limit: if the candidate writes as an account but registered as a seat, the two are joined only after a marker
  (scenario 2).

**2. Same child as class QR learner and form entry.**
- "Same person" writes one sealed row into the Bierzmowanie leaders' area: `people/personLinks.ts`,
  `backend/Api/Identity/PersonLinks.cs` (new), `Sql/0147_person_link.sql` (new).
- Undo sets `removed_at`. "Not the same" is a row too, so the suggestion never returns.
- Nothing else changes: each entry keeps its key, area and form.
- **DECISION Q1** if the class (school) and the form (parish) have different controllers.

**3. Tasks to several classes.**
- One class: as today.
- Three or fourteen classes: the picker (`groups/GroupPicker.tsx`) resolves to a group made of groups (saved
  "Wszystkie klasy 2026/27", or a temporary one ending with the task). It holds **one** Cogita task session.
  `cogita/lesson/MapClassTools.tsx:244-261` takes the picked group instead of one area. A learner in two chosen
  groups reads one session, so it shows once.
- Answers stay per class: batches keep going to the learner's class. B3 is fixed with a rule: the class of that
  base that the learner belongs to and that is under a school, else the first joined. The order is kept, not
  alphabetical (`cogita/classes/classes.ts:123-125`).
- The teacher's done list is computed from the progress the teacher opens (`cogita/Sessions.tsx:339-352`).
- Religion group: a real group made of individual students (§10.6). Accounts and personal links join via
  certificates; guests via BB8 (`backend/Api/Forms/Seat.Roles.cs`, new).
- **Limit:** a religion-group teacher who does not lead the classes sees that progress exists (locked) but not its
  content. That needs C's `learn_batch_area`. In your case you teach all 14 classes, so it does not arise.

**4. Rollover.**
- A cohort is a group that keeps its people. Each year:
  - `groups/rollover.ts` (pure) proposes renames ("7a" → "8a"; "Bierzmowanie 2028: klasa 7 → 8");
  - it archives the leaving cohort (after the sacrament, or grade 8 leaving);
  - it creates incoming cohorts with their intake form or QR.
- `groups/RolloverWizard.tsx` shows the preview. It applies with existing endpoints: rename `POST /workspace/area/{id}/name`,
  archive `Profiles.cs`, create.
- The plan is stored as history in the root's sealed setup history (`Areas/Area.Setup.cs`).
- Links are untouched because nobody moves. Exceptions use BB8/BB9.
- Needs B14 fixed (no class name inside sealed names).
- **DECISION Q2/Q6.**

**5. Oaza.**
- Oaza is a group with roles Koordynator (admin), Animatorzy (write) and Uczestnicy (read). Teams are sub-groups. A
  task group is a sub-group with an end date (BB7): at the end its non-leader memberships are revoked by the archive
  sweep (`Areas/Profiles.cs:727-744`), and renewal skips it (`Areas/Area.Renew.cs`).
- An animator leads only their team's area, so the group window shows only those people. Exact scope
  (`Area.cs:113-140`) makes this hold by key, not by promise.
- Seeing the persons behind a team's "Uczestnicy" role depends on **Q3**.

**6. Domowy Kościół.**
- As in communities today: the coordinator's lead position gets admin and keys in every unit below
  (`communities/communityCompile.ts:243-286`); a circle leader only their own.
- "Move to another Rejon" (`communities/communityEdit.ts:44-50` → `communityImport.ts:142`):
  - re-parents and recomputes access (old Rejon lead dropped, new one joined);
  - **new:** writes `area_parent_ended` so controller history stays right (`Areas/Area.Setup.cs:202-260`);
  - offers to move or alias the circle's pages.
- **Limit:** the old Rejon leader keeps keys already unwrapped (no rotation; Design C).

**7. Shared editing.**
- What exists today:
  - a block (module) bound to an area is edited by every writer of that area (`Pages/Module.cs:315-322`);
  - a page's title, look and layout by the role leading the address (`Pages/Access.cs:10-19`), which can be handed to
    a group role that several people hold (`Access.cs:204-213`).
- Every save publishes.
- B adds an "Editors" group made with the picker, and a visible line "Edytują … · Publikuje …" in the page and
  module editors.
- **DECISION Q5:** draft and approval is Design C or Phase 4 work.

**8. Someone leaves.**
- "Remove from group" (`groups/leave.ts`) collects the person's entries (markers), then for this group and its
  sub-groups:
  - drops certificates (`Area.Settings.cs:248-265`);
  - revokes holds edges into the group's roles: **new rule**, the role's leader may revoke an edge into their role
    (`Roles/Roles.Edit.cs:340-405`);
  - removes seat roles (BB8);
  - drops mini-area grants;
  - re-points the personal link (BB9).
- What ends: everything the service hands out.
- What cannot be taken back, stated in the dialog:
  - anything already read;
  - keys already unwrapped, which open everything ever sealed in that area, including future content until a key cut;
  - copies on their device until refresh or 60 days (`core/copies.ts:73`).
- **DECISION Q4.**

**9. "Something is here".**
- A section returns `locked` from things the viewer already sees:
  - a marker that names an entry in an area the viewer does not read;
  - Cogita `hiddenAreas`;
  - a mini area with `myLevel` null;
  - a ciphertext the viewer holds but cannot open.
- 403/404 from any source becomes `none`/`locked`, never an error.
- R5 forbids asking the service about areas the viewer cannot read.

**10. Offline.**
- Every window source is a GET with ids in the path: where-calls, `GET /workspace/area/{id}/person-links`, existing
  lists. They are opened with `keptFirst`, and `wasCopy` is shown.
- Markers cannot be written offline, because the key to write under must never come from a copy
  (`core/copies.ts:11-12`).
- Per-area copies are pruned when the group list refreshes, as chats already are (`chat/chat.ts:185`).

---

## 12. Recommendation

### 12.1 Phases

| Phase | Content | Migration | Done when |
|---|---|---|---|
| **0 — Fix now** | S1: only write/certify see `seat_key_for_area` and `link_sealed`; link seats re-wrapped under the area's intake by a leader's browser; seat links rotated. S2: touching or adding holders to a role needs its sign key (= leads it); `dropMembers` also ends links minted by members. S3: root document only in a leaders' area. S4: refuse releases under public keys. S6: renewal never revives. B1, B2, B3, B5, B6, B7, B8, B14 | none (S1 data move is browser-driven) | Api.Tests for S1/S2/S6; LocalDB drives: classmate cannot open a guest's seat; student cannot revoke "Uczniowie" |
| **1 — Windows** | BB1–BB5, clickable names in every list of §5, `seat-learn` office renderer, Settings → Access and keys | **0147** | checks + drives for scenarios 1, 2, 9, 10 |
| **2 — Acting** | Picker, groups made of groups (BB6), channel + "reply in my group", per-seat roles (BB8), Remove from group, membership end (BB7), link that stays (BB9) | **0148** | scenarios 3, 5, 6, 8 |
| **3 — Classes and time** | One class (attach Cogita to 0134 classes, intake for the lead role), cohort rollover wizard (BB10), Teach as the class group window, one word "Zadanie" + "Dyżur" | none | scenarios 4, 7 |
| 4 — Only if needed | Design C parts: key cut on leaving, `learn_batch_area`, EC personal links, page drafts | several | per decision |

### 12.2 Migrations and rollback

| Migration | Change | Rollback |
|---|---|---|
| 0147_person_link | `app.person_link(id, area_id → area, epoch, sealed varbinary(max), made_by_role_id → role, made_at, removed_at NULL)` + index on `area_id`. Guarded `IF OBJECT_ID(...) IS NULL`. Deleted with its area in `AreaPurge` | Nothing references it: `DROP TABLE` in a `diagnostics/rollback-0147.sql`. The UI hides the feature when the table is missing (`Schema` guard, as for 0120) |
| 0148_access_role_area_expiry | Drop and create the view with `RoleEdges.Live` (edge expiry) and `a.revoked_at IS NULL` | The previous text of the view is kept verbatim in `diagnostics/rollback-0148.sql` |
| Phase 0 S1 data move (no schema) | A leader's browser re-wraps each link seat's key under the area intake, then NULLs `seat_key_for_area` | Before the move, a copy of `(id, seat_key_for_area, epoch)` goes into `app.access_key_backup` (created by the move script, dropped after 30 days). The restore is one UPDATE. Tested on a private LocalDB copy of the schema with probe data first, never on production |

Applied migrations are never edited. Every new migration is idempotent and recorded with its checksum.

### 12.3 Tests

- **Pure checks (`frontend/scripts`):**
  - `app-people-check`: entry refs, marker merge/undo/"different", section order, locked vs none.
  - `app-audience-resolve-check`: groups made of groups, de-duplication, leaders only.
  - `app-rollover-check`: plan from a tree, preview, exceptions.
  - `app-leave-check`: every route found.
- **Api.Tests:**
  - `WhereChecks`: R1–R7, including that a holder behind a group role never appears.
  - `PersonLinkChecks`.
  - `RoleGuardChecks` (S2).
  - `SeatKeyChecks` (S1).
  - `RenewChecks` (S6).
- **LocalDB drives**, one per scenario 1–10, with `zz-probe-…` accounts. Offline: the drive opens windows with the
  service stopped.
- **Before finishing every phase:** `npm run app:i18n`, `npm --prefix frontend run app:check`, `vite build`,
  `dotnet build`. All new texts go into `locales/{en,de,pl}/people.json` and `groups.json`.

### 12.4 Risks

| Risk | Guard |
|---|---|
| The where-call leaks membership | R1–R7, an Api.Tests matrix, one id per GET |
| Wrong "same person" | never automatic; undo; "different" remembered; the marker shows who made it and when |
| Cross-controller markers | DECISION Q1 |
| Too many areas (groups made of groups) | they live under their maker's top group and are hidden in lists behind their parent; temporary ones end and archive |
| Role graph cost (`Roles.Store.cs:63-104` loads every role and edge per call) grows with groups | Phase 2 limits graph reads to the caller's closure (open finding 12) |
| Stale offline copies show lost groups | prune per-area copies on refresh |
| S1 keys already exposed | cannot be recalled; rotating seat links ends stolen tokens. Whether anyone used the exposure is not knowable (no read log) |
| Live data | every data move is browser-driven, with a backup table and a LocalDB rehearsal |

---

## 13. Questions

1. **Same person across controllers.** The school class and the parish's Bierzmowanie form have different data
   controllers. Where may a "same person" marker live?
   - (a) only when both entries are under one controller — recommended;
   - (b) also in your private leaders' area, knowing it is legally grey;
   - (c) only when the person or a parent binds them (`access_holder`).
2. **Rollover.** Do you agree that a class or candidate cohort keeps its people and is renamed each year ("7a" →
   "8a"), instead of people being moved between fixed "grade 7" and "grade 8" groups?
3. **Who leads sees who belongs.** Today a group's leader does not see which persons from other accounts hold its
   roles ("Uczniowie", "Uczestnicy"), only redemptions of their own links. Should the leaders of a group see the
   persons behind its roles?
4. **Leaving.** Is "the service stops handing out, nothing new reaches them" enough? Or are there groups where
   someone who left must not read content written *after* they left? That needs a key cut (Design C).
5. **Shared editing.** Is "every editor publishes on save, and the page shows who can" enough? Or do you need draft →
   approval → publish for some pages, and which?
6. **Bierzmowanie today.** How do the 80+ candidates come in: one form per year, one form for all years, or the class
   QR? This decides whether a cohort is a form, a role or a group.
7. **Order.** May I start with Phase 0 (security fixes S1–S6 and the listed bugs) before you decide the rest?
